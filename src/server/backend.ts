// The BFF's side of the members area: what the server functions in
// src/lib/api.ts run. It reads the channel's trails (the courses) and their
// videos (the lessons) from the API as the signed-in domain user, and hands
// the pages the shapes in src/lib/types.ts.
//
// Storybook (which has no server) and the demo build (VITE_DEMO=true) swap
// this module for ./example-backend.ts, which serves the example data instead.
import { getRequestEvent, respond } from '@solidjs/web';

import { bannerUrl, profilePhotoUrl, toHubMentor, type ApiChannel } from '../lib/channel';
import {
  toCourse,
  toHubCourse,
  toProgress,
  type ApiPage,
  type ApiTrail,
  type ApiVideo,
  type ApiWatchHistoryEntry,
} from '../lib/trails';
import type { Course, Hub, Progress } from '../lib/types';
import { ApiError, api, creatorChannelId, endSession, storeTokens, type ApiTokens } from './lucky';

type Catalog = { trail: ApiTrail; videos: ApiVideo[] }[];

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

/** Every page of a cursor-paginated listing. */
async function all<K extends string, T>(
  path: string,
  key: K,
  query: Record<string, string> = {},
  auth = true,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await api<ApiPage<K, T>>(path, {
      query: { ...query, limit: PAGE_LIMIT, cursor },
      auth,
    });
    items.push(...page[key]);
    cursor = page.has_more && page.next_cursor ? page.next_cursor : undefined;
  } while (cursor);
  return items;
}

const trailVideos = (trailId: string) =>
  all<'videos', ApiVideo>(`/trails/${trailId}/videos`, 'videos');

/**
 * The channel's trails, each with its videos, oldest trail first (the order
 * the creator built them in). Memoized on the request: a page reads its
 * courses and the progress over them from the same fetch.
 */
function catalog(): Promise<Catalog> {
  const locals = getRequestEvent()!.locals;
  locals.catalog ??= (async () => {
    const trails = await all<'trails', ApiTrail>(`/feed/${creatorChannelId()}/trails`, 'trails', {
      sort: 'oldest',
    });
    return Promise.all(
      trails.map(async (trail) => ({ trail, videos: await trailVideos(trail.id) })),
    );
  })();
  return locals.catalog;
}

/** A 400 (malformed id) or 404 from the API: the thing does not exist. */
const missing = (error: unknown) =>
  error instanceof ApiError && (error.status === 400 || error.status === 404);

export async function listCourses(): Promise<Course[]> {
  return (await catalog()).map(({ trail, videos }) => toCourse(trail, videos));
}

export async function findCourse(id: string): Promise<Course | null> {
  const found = (await catalog()).find(({ trail }) => trail.id === id);
  if (found) return toCourse(found.trail, found.videos);
  // Not in the feed (an unlisted trail) but maybe still open by its link.
  try {
    const [trail, videos] = await Promise.all([
      api<ApiTrail>(`/trails/${id}`),
      trailVideos(id),
    ]);
    return toCourse(trail, videos);
  } catch (error) {
    if (missing(error)) return null;
    throw error;
  }
}

export async function readProgress(): Promise<Progress> {
  const [trails, history] = await Promise.all([catalog(), watchHistory()]);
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

/** The lesson's playable URL (an HLS manifest, signed for a few hours); null when locked. */
export async function lessonVideoUrl(courseId: string, lessonId: string): Promise<string | null> {
  return (await trailVideo(courseId, lessonId))?.asset.play_url ?? null;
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

/**
 * Signs a domain user of this channel in. False when the e-mail and password
 * don't match an account (the API answers 401 for both, and 404 for none).
 */
export async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const answer = await api<{ tokens: ApiTokens }>('/domain_users/sign_ins', {
      method: 'POST',
      auth: false,
      body: { domain_user: { creator_channel_id: creatorChannelId(), email, password } },
    });
    await storeTokens(answer.tokens);
    return true;
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 404, 422].includes(error.status)) return false;
    throw error;
  }
}

/** Revokes the member's tokens at the API and drops the session cookie. */
export async function signOut() {
  await endSession();
  return respond(null, { revalidate: '' });
}
