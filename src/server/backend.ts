// The BFF's side of the members area: what the server functions in
// src/lib/api.ts run. It reads the channel's trails (the courses) and their
// videos (the lessons) from the API as the signed-in domain user, and hands
// the pages the shapes in src/lib/types.ts.
//
// Storybook (which has no server) and the demo build (VITE_DEMO=true) swap
// this module for ./example-backend.ts, which serves the example data instead.
import { getRequestEvent, respond } from '@solidjs/web';
import type { RequestEvent, ResponseStub } from '@solidjs/web';

import {
  codeRefusal,
  emailChangeRefusal,
  passwordRefusal,
  toMember,
  type ApiDomainUser,
  type CodeResult,
  type CodeSent,
  type EmailChangeSent,
  type PasswordResult,
  type VerificationSent,
} from '../lib/account';
import { bannerUrl, profilePhotoUrl, toHubMentor, type ApiChannel } from '../lib/channel';
import {
  LIFETIME_MONTHS,
  termTotalCents,
  toPixCharge,
  toPixStatus,
  type ApiOrderStatus,
  type ApiPixOrder,
} from '../lib/checkout';
import {
  toCourse,
  toHubCourse,
  toProgress,
  type ApiPage,
  type ApiTrail,
  type ApiVideo,
  type ApiWatchHistoryEntry,
} from '../lib/trails';
import { cableUrl, type CableTicket } from '../lib/cable';
import { fromApiMessage, type ApiDirectMessage } from '../lib/notices';
import {
  NOTIFICATION_GROUPS,
  toMemberNotification,
  type ApiNotification,
} from '../lib/notifications';
import type {
  Course,
  Hub,
  Member,
  Notice,
  NotificationSettings,
  Notifications,
  Offer,
  PixStart,
  PixStatus,
  Progress,
} from '../lib/types';
import { usernameProblem } from '../lib/username';
import { GOOGLE_RETURN_PATH, keepVerifier, takeVerifier } from './google';
import {
  ApiError,
  api,
  apiUrl,
  creatorChannelId,
  endSession,
  markUsernameMade,
  needsUsername,
  siteUrl,
  storeTokens,
  type ApiAccount,
  type ApiTokens,
} from './lucky';
import { seal, signedCookie, unseal } from './session';

/**
 * The channel's trails with their videos, and whether the member has the
 * channel's access, which opens its `subscriber_only` trails.
 */
type Catalog = { trails: { trail: ApiTrail; videos: ApiVideo[] }[]; unlocked: boolean };

declare module '@solidjs/web' {
  interface RequestEventLocals {
    /** The trails and their videos, read once per request (see `catalog`). */
    catalog?: Promise<Catalog>;
    /** The channel's public page, read once per request (see `channelPage`). */
    channel?: Promise<ApiChannel>;
  }
}

/** The largest page the API serves. */
const PAGE_LIMIT = 30;

/**
 * Every page of a cursor-paginated listing, and whether the member has the
 * channel's access, which the trails feed and a trail's videos say on each
 * page.
 */
async function listing<K extends string, T>(
  path: string,
  key: K,
  query: Record<string, string> = {},
  auth = true,
): Promise<{ items: T[]; unlocked: boolean }> {
  const items: T[] = [];
  let unlocked = false;
  let cursor: string | undefined;
  do {
    const page = await api<ApiPage<K, T>>(path, {
      query: { ...query, limit: PAGE_LIMIT, cursor },
      auth,
    });
    items.push(...page[key]);
    unlocked = page.has_active_subscription ?? false;
    cursor = page.has_more && page.next_cursor ? page.next_cursor : undefined;
  } while (cursor);
  return { items, unlocked };
}

/** Every page of a cursor-paginated listing. */
async function all<K extends string, T>(
  path: string,
  key: K,
  query: Record<string, string> = {},
  auth = true,
): Promise<T[]> {
  return (await listing<K, T>(path, key, query, auth)).items;
}

const trailVideos = (trailId: string) =>
  listing<'videos', ApiVideo>(`/trails/${trailId}/videos`, 'videos');

/**
 * The channel's trails, each with its videos, oldest trail first (the order
 * the creator built them in). Memoized on the request: a page reads its
 * courses and the progress over them from the same fetch.
 */
function catalog(): Promise<Catalog> {
  const locals = getRequestEvent()!.locals;
  locals.catalog ??= (async () => {
    const feed = await listing<'trails', ApiTrail>(`/feed/${creatorChannelId()}/trails`, 'trails', {
      sort: 'oldest',
    });
    const trails = await Promise.all(
      feed.items.map(async (trail) => ({ trail, videos: (await trailVideos(trail.id)).items })),
    );
    return { trails, unlocked: feed.unlocked };
  })();
  return locals.catalog;
}

/** A 400 (malformed id) or 404 from the API: the thing does not exist. */
const missing = (error: unknown) =>
  error instanceof ApiError && (error.status === 400 || error.status === 404);

export async function listCourses(): Promise<Course[]> {
  const { trails, unlocked } = await catalog();
  return trails.map(({ trail, videos }) => toCourse(trail, videos, unlocked));
}

export async function findCourse(id: string): Promise<Course | null> {
  const { trails, unlocked } = await catalog();
  const found = trails.find(({ trail }) => trail.id === id);
  if (found) return toCourse(found.trail, found.videos, unlocked);
  // Not in the feed (an unlisted trail) but maybe still open by its link.
  // The trail's own page does not say whether the member has access; its
  // videos do.
  try {
    const [trail, videos] = await Promise.all([api<ApiTrail>(`/trails/${id}`), trailVideos(id)]);
    return toCourse(trail, videos.items, videos.unlocked);
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

export async function readProgress(): Promise<Progress> {
  const [{ trails }, history] = await Promise.all([catalog(), watchHistory()]);
  return toProgress(trails, history);
}

/** The most recent page of what the member watched; empty until their e-mail is verified (403). */
async function watchHistory(): Promise<ApiWatchHistoryEntry[]> {
  try {
    const page = await api<ApiPage<'items', ApiWatchHistoryEntry>>('/domain_users/watch_history', {
      query: { limit: PAGE_LIMIT },
    });
    return page.items;
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return [];
    throw error;
  }
}

/**
 * The channel's public page (its brand: name, bio, profile photo, banner),
 * read from the API on every request, so what the creator changes there
 * shows here on the next load (the API drops its cached page when the brand
 * changes). The page is public: no member token goes with the call.
 */
function channelPage(): Promise<ApiChannel> {
  const locals = getRequestEvent()!.locals;
  locals.channel ??= api<ApiChannel>(`/creator_channels/${creatorChannelId()}`, { auth: false });
  return locals.channel;
}

/** The creator's profile photo: the channel's `profile_asset`. Null without a photo. */
export async function creatorPhotoUrl(): Promise<string | null> {
  try {
    return profilePhotoUrl(await channelPage());
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

/**
 * What the landing page shows of the channel: its brand and its trails, as
 * any visitor may read them. The page has to open whatever happens to the
 * API, so a failure is logged and answers an empty hub, which the page
 * renders without those sections.
 */
export async function readHub(): Promise<Hub> {
  try {
    const [channel, trails] = await Promise.all([
      channelPage(),
      all<'trails', ApiTrail>(
        `/feed/${creatorChannelId()}/trails`,
        'trails',
        { sort: 'oldest' },
        false,
      ),
    ]);
    return {
      mentor: toHubMentor(channel),
      bannerUrl: bannerUrl(channel),
      courses: trails.map(toHubCourse),
    };
  } catch (error) {
    console.error('hub: could not read the channel from the API', error);
    return { mentor: null, courses: [] };
  }
}

/**
 * The lifetime access that unlocks the locked courses: its price, as the
 * API charges it for LIFETIME_MONTHS, and the channel's brand for the
 * checkout's header. Null when the channel can't be read: the pages offer
 * it without a price, and the Pix says what it charges.
 */
export async function readOffer(): Promise<Offer | null> {
  try {
    const channel = await channelPage();
    return {
      priceCents: termTotalCents(channel, LIFETIME_MONTHS),
      creator: toHubMentor(channel),
      bannerUrl: bannerUrl(channel),
    };
  } catch (error) {
    console.error('offer: could not read the channel from the API', error);
    return null;
  }
}

/**
 * The API's `code` for a creator whose Mercado Pago account has no Pix key
 * (409): Mercado Pago will not charge for them until they register one.
 */
const NO_PIX_KEY = 'seller_pix_key_missing';

/**
 * Makes a Pix for the lifetime access, in the member's name: an order of
 * LIFETIME_MONTHS of the channel's subscription, as the API calls it.
 * `indisponivel` while the creator has no Pix key to be paid with, which is
 * theirs to fix; null when the API made none for any other reason (Mercado
 * Pago refused it, or the creator has no payment account): the checkout
 * offers to try again. Touches no query on screen.
 */
export async function startPixPayment(): Promise<PixStart> {
  try {
    const order = await api<ApiPixOrder>('/pix_orders', {
      method: 'POST',
      body: {
        process_pix_orders: {
          type: 'Subscription',
          seller_channel_id: creatorChannelId(),
          subscription_months: LIFETIME_MONTHS,
        },
      },
    });
    return respond(toPixCharge(order), { revalidate: '' });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if ((error.body as { code?: string } | null)?.code === NO_PIX_KEY) {
      console.warn('pix: the creator has no Pix key in Mercado Pago yet');
      return respond('indisponivel', { revalidate: '' });
    }
    console.error('pix: the API made no Pix', error.status, error.body);
    return respond(null, { revalidate: '' });
  }
}

/** The order codes the API makes: `OR-` and 16 hex digits. */
const ORDER_CODE = /^OR-[0-9a-f]{16}$/;

/**
 * Where the member's Pix stands. `expirado` too for an order that is not
 * the member's (404) or a code the API never makes; null when the API could
 * not tell, and the checkout asks again. Touches no query on screen, paid
 * or not: the checkout asks every few seconds, and once paid it refreshes
 * the courses itself when it closes, so the page behind it does not drop
 * the checkout as the course it was opened from unlocks.
 */
export async function readPixPayment(code: string): Promise<PixStatus | null> {
  if (!ORDER_CODE.test(code)) return respond('expirado', { revalidate: '' });
  try {
    const order = await api<{ status: ApiOrderStatus }>(`/pix_orders/${code}`);
    return respond(toPixStatus(order.status), { revalidate: '' });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 400 || error.status === 404)
      return respond('expirado', { revalidate: '' });
    return respond(null, { revalidate: '' });
  }
}

/** One video of a trail, or null when it is not there (or of another trail). */
async function trailVideo(courseId: string, lessonId: string): Promise<ApiVideo | null> {
  try {
    const video = await api<ApiVideo>(`/videos/${lessonId}`);
    return video.trail_id === courseId ? video : null;
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

/**
 * The lesson's playable URL: its HLS playlist, with a media token that ends
 * three hours after the API signed it (src/lib/media.ts). Null when locked.
 */
export async function lessonVideoUrl(courseId: string, lessonId: string): Promise<string | null> {
  return (await trailVideo(courseId, lessonId))?.asset.play_url ?? null;
}

/**
 * The same URL signed again, for a player whose token ended. Touches no
 * query on screen: the player swaps the URL itself, where it stopped.
 */
export async function renewLessonVideoUrl(
  courseId: string,
  lessonId: string,
): Promise<string | null> {
  return respond(await lessonVideoUrl(courseId, lessonId), { revalidate: '' });
}

/**
 * The API keeps a watch position per video, not a "done" flag: a lesson is
 * marked done by saving the position at its end, and undone by saving it at
 * the start (see COMPLETED_AT_PERCENT).
 */
export async function saveLessonCompleted(courseId: string, lessonId: string, completed: boolean) {
  const video = await trailVideo(courseId, lessonId);
  if (!video) return;
  const duration = video.asset.duration_in_milliseconds;
  await saveProgress(lessonId, completed ? duration : 0, duration);
}

/**
 * Puts a lesson the member opens in their watch history, which is what
 * "Continuar de onde parou" reads. Only for a video with no position yet, so
 * it never rewinds one. Touches no query on screen: nothing there changed.
 */
export async function recordVisit(courseId: string, lessonId: string) {
  const video = await trailVideo(courseId, lessonId);
  if (video && video.video_progress_ms === null) {
    await saveProgress(lessonId, 0, video.asset.duration_in_milliseconds);
  }
  return respond(null, { revalidate: '' });
}

function saveProgress(videoId: string, positionMs: number, durationMs: number) {
  return api(`/videos/${videoId}/progress`, {
    method: 'POST',
    body: { position_ms: positionMs, duration_ms: durationMs },
  });
}

/** What the API answers a sign-in with: the account and its tokens. */
type SignedIn = { domain_user: ApiAccount; tokens: ApiTokens };

/**
 * Signs a domain user of this channel in. False when the e-mail and password
 * don't match an account (the API answers 401 for both, and 404 for none).
 */
export async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const answer = await api<SignedIn>('/domain_users/sign_ins', {
      method: 'POST',
      auth: false,
      body: { domain_user: { creator_channel_id: creatorChannelId(), email, password } },
    });
    await storeTokens(answer.tokens, answer.domain_user);
    return true;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 404, 422].includes(error.status)) return false;
    throw error;
  }
}

/**
 * What kept an account from being opened, by field: `em-uso` when another
 * account of the channel has the e-mail or the username, `invalido` (or
 * `invalida`) when the API's rules refuse it. `form` is about no one field:
 * too many tries from this address or e-mail (`limite`), or anything else
 * the API refused (`recusado`).
 */
export type SignUpErrors = {
  email?: 'em-uso' | 'invalido';
  username?: 'em-uso' | 'invalido';
  password?: 'invalida';
  form?: 'limite' | 'recusado';
};

/** The API's messages by field, on a 400. */
type FieldErrors = Partial<Record<string, string[]>>;

const taken = (messages?: string[]) => messages?.some((message) => message.includes('taken'));

/**
 * Opens an account on this channel with an e-mail, a username and a
 * password, and signs the new member in. Null when it is open; otherwise
 * what kept it from opening.
 */
export async function signUp(
  email: string,
  username: string,
  password: string,
): Promise<SignUpErrors | null> {
  if (usernameProblem(username)) return { username: 'invalido' };
  try {
    const answer = await api<SignedIn>('/domain_users/sign_ups', {
      method: 'POST',
      auth: false,
      body: {
        domain_user: {
          creator_channel_id: creatorChannelId(),
          email,
          username,
          password,
          password_confirmation: password,
        },
      },
    });
    await storeTokens(answer.tokens, answer.domain_user);
    return null;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 429) return { form: 'limite' };
    if (error.status !== 400 && error.status !== 422) throw error;
    const fields = (error.body as { errors?: FieldErrors } | null)?.errors ?? {};
    const found: SignUpErrors = {};
    if (fields.email) found.email = taken(fields.email) ? 'em-uso' : 'invalido';
    if (fields.username) found.username = taken(fields.username) ? 'em-uso' : 'invalido';
    if (fields.password || fields.password_confirmation) found.password = 'invalida';
    return Object.keys(found).length > 0 ? found : { form: 'recusado' };
  }
}

/** Revokes the member's tokens at the API and drops the session cookie. */
export async function signOut() {
  await endSession();
  return respond(null, { revalidate: '' });
}

/**
 * Starts a Google sign-in (the first of the API's three steps): keeps a new
 * PKCE verifier in this browser's cookie and answers the URL of Google's
 * page, for the browser to go to. Google sends it back through the API to
 * GOOGLE_RETURN_PATH. A visitor, so no member token.
 */
export async function startGoogleSignIn(): Promise<string> {
  const challenge = await keepVerifier();
  const { auth_url } = await api<{ auth_url: string }>(
    `/domain_users/google_auth/${creatorChannelId()}`,
    { query: { return_to: siteUrl(GOOGLE_RETURN_PATH), code_challenge: challenge }, auth: false },
  );
  return auth_url;
}

/**
 * How a Google sign-in ended: `entrou`, the member is in; `nome-de-usuario`,
 * in too, but with the placeholder username a Google sign-up gets, so they
 * make theirs first; `recusado`, no session (the code expired, was used, or
 * came to a browser that did not start the sign-in).
 */
export type GoogleSignIn = 'entrou' | 'nome-de-usuario' | 'recusado';

/**
 * Ends a Google sign-in: trades the code the browser came back with, and the
 * verifier only this browser holds, for the member's tokens. Takes the
 * verifier either way, so a code arrives for one try.
 */
export async function finishGoogleSignIn(code: string | null): Promise<GoogleSignIn> {
  const verifier = await takeVerifier();
  if (!code || !verifier) return 'recusado';
  try {
    const answer = await api<SignedIn>('/domain_users/google_auth', {
      method: 'POST',
      auth: false,
      body: {
        google_auth: { code, code_verifier: verifier, creator_channel_id: creatorChannelId() },
      },
    });
    await storeTokens(answer.tokens, answer.domain_user);
    return (await needsUsername()) ? 'nome-de-usuario' : 'entrou';
  } catch (error) {
    if (error instanceof ApiError && [400, 404, 422].includes(error.status)) return 'recusado';
    throw error;
  }
}

/**
 * Whether a username is free on this channel (it is unique among the
 * channel's members). False for one the API's rules refuse.
 */
export async function usernameAvailable(username: string): Promise<boolean> {
  if (usernameProblem(username)) return false;
  const { available } = await api<{ available: boolean }>(
    `/domain_users/check_username/${creatorChannelId()}/${encodeURIComponent(username)}`,
    { auth: false },
  );
  return available;
}

/**
 * The member's own username in place of the placeholder (or of the one they
 * had). `feito` lets the pages open; `em-uso` when another member of the
 * channel has it; `invalido` when the API's rules refuse it.
 */
export type UsernameResult = 'feito' | 'em-uso' | 'invalido';

export async function createUsername(username: string): Promise<UsernameResult> {
  if (usernameProblem(username)) return 'invalido';
  try {
    await api('/domain_users/me', { method: 'PUT', body: { domain_user: { username } } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) {
      const errors = (error.body as { errors?: { username?: string[] } } | null)?.errors;
      return errors?.username?.some((message) => message.includes('taken')) ? 'em-uso' : 'invalido';
    }
    throw error;
  }
  await markUsernameMade();
  return 'feito';
}

/** The signed-in member's account. */
function account(): Promise<ApiDomainUser> {
  return api<ApiDomainUser>('/domain_users/me');
}

/** The member's own account: their username, e-mail and whether it is confirmed. */
export async function readMember(): Promise<Member> {
  return toMember(await account());
}

/** Whether the API refused the operation's fields (an `Avram::InvalidOperationError`). */
const refused = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 400 || error.status === 422);

const tooMany = (error: unknown) => error instanceof ApiError && error.status === 429;

/**
 * Asks the API to e-mail a password reset code to an account of this
 * channel. Its id, which the reset names, when there is one; null when no
 * account has the e-mail.
 */
async function requestResetCode(email: string): Promise<string | null | 'limite'> {
  try {
    const { domain_user_id } = await api<{ domain_user_id: string }>(
      '/domain_users/auth/request_reset_password',
      {
        method: 'POST',
        auth: false,
        body: { reset_password: { creator_channel_id: creatorChannelId(), email } },
      },
    );
    return domain_user_id;
  } catch (error) {
    if (tooMany(error)) return 'limite';
    if (error instanceof ApiError && (error.status === 404 || refused(error))) return null;
    throw error;
  }
}

/** Sets an account's password with the code e-mailed to it. Signs it out everywhere. */
async function setPassword(
  userId: string,
  code: string,
  password: string,
): Promise<PasswordResult> {
  try {
    await api(`/domain_users/auth/${encodeURIComponent(userId)}/reset_password`, {
      method: 'PUT',
      auth: false,
      body: { reset_password: { token: code, password, password_confirmation: password } },
    });
    return 'feito';
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return 'codigo';
    if (refused(error)) return passwordRefusal(error.body);
    throw error;
  }
}

/** As long as the API keeps a code (`OneTimePassword` ttl_seconds). */
const CODE_TTL_SECONDS = 15 * 60;

/**
 * Which account a reset is for, between asking for the code and using it:
 * sealed, so no one reads in the cookie whether an e-mail has an account.
 */
const resetCookie = signedCookie('password_reset', { maxAge: CODE_TTL_SECONDS });

const requestEvent = () => getRequestEvent() as RequestEvent & { response: ResponseStub };

/**
 * E-mails a code to reset the password of the account with this e-mail, if
 * there is one. Answers the same either way: when there is none, the cookie
 * holds the seal of an id no account has, so it can't tell them apart.
 */
export async function requestPasswordReset(email: string): Promise<CodeSent> {
  const userId = await requestResetCode(email);
  if (userId === 'limite') return respond('limite', { revalidate: '' });
  requestEvent().response.headers.append(
    'set-cookie',
    await resetCookie.serialize(await seal(userId ?? crypto.randomUUID())),
  );
  return respond('enviado', { revalidate: '' });
}

/** Sets a new password with the code `requestPasswordReset` e-mailed. */
export async function resetPassword(code: string, password: string): Promise<PasswordResult> {
  const e = requestEvent();
  const sealed = await resetCookie.parse(e.request.headers.get('cookie'));
  const userId = sealed ? await unseal(sealed) : null;
  const result = userId ? await setPassword(userId, code, password) : 'codigo';
  if (result === 'feito') {
    e.response.headers.append('set-cookie', await resetCookie.serialize('', { maxAge: 0 }));
  }
  return respond(result, { revalidate: '' });
}

/** E-mails the signed-in member a code to change their password. */
export async function sendPasswordCode(): Promise<CodeSent> {
  const { email } = await account();
  const sent = await requestResetCode(email);
  return respond(sent === 'limite' ? 'limite' : 'enviado', { revalidate: '' });
}

/**
 * Changes the signed-in member's password with the code `sendPasswordCode`
 * e-mailed. The API then signs the account out everywhere; this browser
 * signs back in with the new password, so the member stays in.
 */
export async function changePassword(code: string, password: string): Promise<PasswordResult> {
  const { id, email } = await account();
  const result = await setPassword(id, code, password);
  if (result === 'feito') await signIn(email, password);
  return respond(result, { revalidate: '' });
}

/** E-mails the member a code to confirm their e-mail; `confirmado` when it already is. */
export async function sendVerificationCode(): Promise<VerificationSent> {
  try {
    await api('/domain_users/verify_email', { method: 'POST' });
    return respond('enviado', { revalidate: '' });
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return respond('confirmado', { revalidate: 'member' });
    }
    if (tooMany(error)) return respond('limite', { revalidate: '' });
    throw error;
  }
}

/** Confirms the member's e-mail with the code `sendVerificationCode` e-mailed. */
export async function verifyEmail(code: string): Promise<CodeResult> {
  try {
    await api('/domain_users/verify_email', {
      method: 'PUT',
      body: { verify_email: { token: code } },
    });
    return respond('feito', { revalidate: 'member' });
  } catch (error) {
    if (refused(error)) return respond(codeRefusal(error.body), { revalidate: '' });
    throw error;
  }
}

/** E-mails a code to the new address, which the change waits for. */
export async function requestEmailChange(email: string): Promise<EmailChangeSent> {
  try {
    await api('/domain_users/change_email', {
      method: 'POST',
      body: { request_change_email: { new_email: email } },
    });
    return respond('enviado', { revalidate: '' });
  } catch (error) {
    if (tooMany(error)) return respond('limite', { revalidate: '' });
    if (refused(error)) return respond(emailChangeRefusal(error.body), { revalidate: '' });
    throw error;
  }
}

/**
 * Changes the member's e-mail to the one `requestEmailChange` sent the code
 * to, which confirms it too. The API then signs the account out everywhere:
 * the session ends here as well, and the member signs in with the new e-mail.
 */
export async function confirmEmailChange(code: string): Promise<CodeResult> {
  try {
    await api('/domain_users/change_email', {
      method: 'PUT',
      body: { process_change_email: { token: code } },
    });
  } catch (error) {
    if (refused(error)) return respond(codeRefusal(error.body), { revalidate: '' });
    throw error;
  }
  await endSession();
  return respond('feito', { revalidate: '' });
}

/** The member's thread with the channel, where the Creator's notices are. */
const thread = () => `/direct_messages/${creatorChannelId()}/CreatorChannel`;

/** The largest page of a thread the API serves. */
const NOTICES_LIMIT = 50;

/**
 * The Creator's latest notices, newest first: the API's direct messages
 * between the member and the channel, the Creator's side only (the member
 * has no field to answer).
 */
export async function readNotices(): Promise<Notice[]> {
  const page = await api<{ messages: ApiDirectMessage[] }>(thread(), {
    query: { limit: NOTICES_LIMIT },
  });
  return page.messages.flatMap((message) => fromApiMessage(message) ?? []);
}

/** The notices the member has not opened yet. */
export async function unreadNoticeCount(): Promise<number> {
  const page = await api<{ rooms: { unread_count: number }[] }>('/direct_message_rooms', {
    query: { limit: 1 },
  });
  return page.rooms[0]?.unread_count ?? 0;
}

/** The member opened the notices: none is unread any more. Touches nothing on screen. */
export async function markNoticesRead() {
  await api(`${thread()}/read`, { method: 'PUT' });
  return respond(null, { revalidate: 'unread-notices' });
}

/**
 * A ticket for the Avisos page to open the API's socket with and hear new
 * notices as they are sent: good for one connection in the next 60 s, and
 * never the member's access token. Null for a member whose e-mail is not
 * verified yet (the API's 403), who reads the notices without the live feed.
 */
export async function noticesTicket(): Promise<CableTicket | null> {
  try {
    const { ticket } = await api<{ ticket: string }>('/domain_users/cable_tickets', {
      method: 'POST',
    });
    return { url: cableUrl(apiUrl()), ticket, channelId: creatorChannelId() };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}

/** The member's notifications, newest first, and how many they have not seen. */
export async function readNotifications(): Promise<Notifications> {
  const page = await api<{ notifications: ApiNotification[]; unread_count: number }>(
    '/notifications',
    { query: { limit: PAGE_LIMIT } },
  );
  return {
    items: page.notifications.flatMap((item) => toMemberNotification(item) ?? []),
    unreadCount: page.unread_count,
  };
}

/** How many notifications the member has not seen: the bell's count, read often. */
export async function unreadNotificationCount(): Promise<number> {
  return (await api<{ unread_count: number }>('/notifications/unread_count')).unread_count;
}

/** The member opened the bell: everything up to now is seen. */
export async function markNotificationsSeen() {
  await api('/notifications/seen', { method: 'PUT' });
  return respond(null, { revalidate: 'unread-notifications' });
}

export async function readNotificationSettings(): Promise<NotificationSettings> {
  const { muted_kinds } = await api<{ muted_kinds: string[] }>('/notifications/preferences');
  return { muted: muted_kinds };
}

/**
 * Saves which kinds the member turned off. The API replaces the whole list,
 * so a kind muted elsewhere that no switch here names stays muted.
 */
export async function saveNotificationSettings(muted: string[]) {
  const named = new Set<string>(NOTIFICATION_GROUPS.flatMap((group) => [...group.kinds]));
  const current = await readNotificationSettings();
  const muted_kinds = [...current.muted.filter((kind) => !named.has(kind)), ...muted];
  await api('/notifications/preferences', { method: 'PUT', body: { muted_kinds } });
  return respond(null, { revalidate: 'notification-settings' });
}

/**
 * Where a video a notification names opens here: its lesson, at the trail
 * it is part of. Null for one that is no lesson (or is gone).
 */
export async function lessonHref(videoId: string): Promise<string | null> {
  try {
    const video = await api<ApiVideo>(`/videos/${videoId}`);
    return video.trail_id
      ? `/cursos/${encodeURIComponent(video.trail_id)}/aulas/${encodeURIComponent(video.id)}`
      : null;
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}
