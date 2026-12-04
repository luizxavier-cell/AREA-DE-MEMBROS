// The BFF's client for the backend (api_lucky). Server-only: the browser
// talks to this app's server functions, never to the API, so neither the
// channel's API token nor the member's tokens ever reach page scripts.
//
// The channel is self-hosted (api_only): this server is the frontend its
// creator hosts. Every call carries the channel's token as X-Edge-Secret and
// the visitor's address as X-Visitor-IP, so the API rate-limits each member
// by their own IP rather than this server's. A signed-in member's calls also
// carry their access token (Bearer), kept in the session cookie.
import { getRequestEvent, redirect } from '@solidjs/web';
import type { StartRequestEvent } from '@solidjs/vite-plugin';
import { env } from 'virtual:solid-env/server';

import { isPlaceholderUsername } from '../lib/username';
import { clearSession, getSession, setSession, type SessionData } from './session';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
    path: string,
  ) {
    super(`API ${status} on ${path}`);
  }
}

/** The tokens the API answers a sign-in or a refresh with. */
export type ApiTokens = { access_token: string; refresh_token: string; expires_in: number };

type Tokens = Required<Pick<SessionData, 'accessToken' | 'refreshToken' | 'accessExpiresAt'>>;

declare module '@solidjs/web' {
  interface RequestEventLocals {
    /**
     * Tokens written during this request (sign-in, refresh). The session
     * read only sees the cookie the request arrived with, so what was just
     * written is read from here.
     */
    tokens?: Tokens | null;
    /** Whether the member still has to make their username, as written during this request. */
    needsUsername?: boolean;
  }
}

/** Refresh this long before the access token expires, so no call races it. */
const REFRESH_MARGIN_MS = 30_000;

/** The API settings from env.ts, or an error naming what is missing. */
function settings() {
  const { API_URL, CREATOR_CHANNEL_ID, BLOOM_SPACE_TOKEN } = env;
  const missing = Object.entries({ API_URL, CREATOR_CHANNEL_ID, BLOOM_SPACE_TOKEN })
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`lucky: set ${missing.join(', ')} (see .env.example) to reach the API`);
  }
  return {
    url: API_URL!.endsWith('/') ? API_URL! : `${API_URL}/`,
    channelId: CREATOR_CHANNEL_ID!,
    token: BLOOM_SPACE_TOKEN!,
  };
}

function event(): StartRequestEvent {
  const e = getRequestEvent();
  if (!e) throw new Error('lucky: no request event — call from a server function or middleware');
  return e as StartRequestEvent;
}

/**
 * The visitor's address as this server sees it: the rightmost
 * X-Forwarded-For entry (the one the proxy in front of this server added)
 * or the TCP peer.
 */
function visitorIp(e: StartRequestEvent): string | undefined {
  const forwarded = e.request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  if (forwarded) return forwarded;
  const native = e.nativeEvent as { socket?: { remoteAddress?: string } } | undefined;
  return native?.socket?.remoteAddress;
}

export type ApiRequest = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Query string parameters. */
  query?: Record<string, string | number | undefined>;
  /** JSON body. */
  body?: unknown;
  /** Sends the member's access token. True by default. */
  auth?: boolean;
};

/** One call to the API. Resolves with the parsed JSON (null for an empty body). */
export async function api<T>(path: string, request: ApiRequest = {}): Promise<T> {
  const e = event();
  const config = settings();
  const url = new URL(path.replace(/^\//, ''), config.url);
  for (const [key, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const headers = new Headers({
    accept: 'application/json',
    'x-edge-secret': config.token,
  });
  const ip = visitorIp(e);
  if (ip) headers.set('x-visitor-ip', ip);
  if (request.body !== undefined) headers.set('content-type', 'application/json');

  if (request.auth ?? true) {
    const tokens = await currentTokens();
    if (!tokens) throw await signedOut();
    headers.set('authorization', `Bearer ${tokens.accessToken}`);
  }

  const response = await fetch(url, {
    method: request.method ?? 'GET',
    headers,
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
  });
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;

  if (response.status === 401 && (request.auth ?? true)) throw await signedOut();
  if (!response.ok) throw new ApiError(response.status, body, url.pathname);
  return body as T;
}

/** Ends the session and sends the member to the sign-in page. */
async function signedOut(): Promise<Response> {
  event().locals.tokens = null;
  await clearSession();
  return redirect('/entrar');
}

/** The member's tokens for this request, or null when signed out. */
export async function currentTokens(): Promise<Tokens | null> {
  const e = event();
  if (e.locals.tokens !== undefined) return e.locals.tokens;
  const session = await getSession();
  const { accessToken, refreshToken, accessExpiresAt } = session ?? {};
  return accessToken && refreshToken && accessExpiresAt
    ? { accessToken, refreshToken, accessExpiresAt }
    : null;
}

/** The account a sign-in answers with, beside the tokens. Only what is used here. */
export type ApiAccount = { username: string };

/**
 * Stores tokens the API just issued, for the rest of this request and the
 * cookie. A sign-in names its account, and so whether the member still has
 * the placeholder username of a Google sign-up; a refresh keeps what the
 * session said.
 */
export async function storeTokens(tokens: ApiTokens, account?: ApiAccount): Promise<void> {
  const next: Tokens = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    accessExpiresAt: Date.now() + tokens.expires_in * 1000,
  };
  const naming = account ? isPlaceholderUsername(account.username) : await needsUsername();
  await writeSession(next, naming);
}

async function writeSession(tokens: Tokens, naming: boolean): Promise<void> {
  const locals = event().locals;
  locals.tokens = tokens;
  locals.needsUsername = naming;
  await setSession({ ...tokens, ...(naming ? { needsUsername: true } : {}) });
}

/** Whether the signed-in member still has to make their username (see storeTokens). */
export async function needsUsername(): Promise<boolean> {
  if (!(await currentTokens())) return false;
  const written = event().locals.needsUsername;
  if (written !== undefined) return written;
  return (await getSession())?.needsUsername ?? false;
}

/** The member made their username: the pages stop asking for it. */
export async function markUsernameMade(): Promise<void> {
  const tokens = await currentTokens();
  if (tokens) await writeSession(tokens, false);
}

/**
 * An absolute URL of this site, for the API to send the browser back to.
 * SITE_URL when set; otherwise the address the request came to, in https
 * when the proxy in front of this server says the visitor used it.
 */
export function siteUrl(path: string): string {
  const e = event();
  if (env.SITE_URL) return new URL(path, env.SITE_URL).href;
  const url = new URL(e.request.url);
  const proto = e.request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
  if (proto === 'https' || proto === 'http') url.protocol = `${proto}:`;
  return new URL(path, url.origin).href;
}

/**
 * Trades the refresh token for new tokens when the access token is about to
 * expire. Runs in the middleware, before anything renders, so the new cookie
 * goes out with the response head. False when the member is signed out (or
 * the refresh token was refused, which signs them out).
 */
export async function ensureFreshTokens(): Promise<boolean> {
  const tokens = await currentTokens();
  if (!tokens) return false;
  if (tokens.accessExpiresAt - REFRESH_MARGIN_MS > Date.now()) return true;

  try {
    const fresh = await api<ApiTokens>('/domain_users/tokens', {
      method: 'POST',
      body: { refresh_token: tokens.refreshToken },
      auth: false,
    });
    await storeTokens(fresh);
    return true;
  } catch (error) {
    // 429: another request is exchanging this same token right now; the
    // access token may still work, so let this request go on with it.
    if (error instanceof ApiError && error.status === 429) return true;
    event().locals.tokens = null;
    await clearSession();
    return false;
  }
}

/** Revokes the member's refresh token at the API and ends the session. */
export async function endSession(): Promise<void> {
  const tokens = await currentTokens();
  if (tokens) {
    try {
      await api('/domain_users/sign_ins', {
        method: 'DELETE',
        query: { refresh_token: tokens.refreshToken },
      });
    } catch {
      // Signed out either way: the cookie goes below.
    }
  }
  event().locals.tokens = null;
  await clearSession();
}

export const creatorChannelId = () => settings().channelId;

/** The API's base URL, for what is built beside it (its socket). */
export const apiUrl = () => settings().url;
