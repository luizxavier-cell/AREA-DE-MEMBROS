// Signed cookie sessions: `@remix-run/cookie` (signed HMAC-SHA256 on pure
// WebCrypto — node/deno/bun/workerd — with secret rotation built in)
// composed over @solidjs/web's request event. There is no Solid session API
// on purpose: cookies are a web standard, so sessions compose from a
// standard cookie library instead of a framework opinion.
//
// Reads come off `event.request`; writes append to the `event.response`
// stub and ride whatever response leaves, thrown redirects included (the
// set-session-then-`throw redirect()` login flow works by construction).
//
// Signed, NOT encrypted: the payload is tamper-proof but client-readable.
// Never put secrets in it. (The virtual:solid-env/server import is also the
// server-only boundary: pulling this module into client code fails the
// build, naming the importer.)
import { getRequestEvent } from '@solidjs/web';
import type { RequestEvent, ResponseStub } from '@solidjs/web';
import { createCookie } from '@remix-run/cookie';
import { env } from 'virtual:solid-env/server';

/** Augment with whatever the app stores; keep it small (cookies cap at ~4KB). */
export interface SessionData {
  userId?: string;
  /**
   * The signed-in domain user's API tokens (see src/server/lucky.ts). The
   * cookie is httpOnly, so page scripts never see them; it is signed, not
   * encrypted, which leaves them as exposed as any session id in a cookie.
   */
  accessToken?: string;
  refreshToken?: string;
  /** When the access token expires, in epoch milliseconds. */
  accessExpiresAt?: number;
  /**
   * The member still has the placeholder username a Google sign-up gets, so
   * every page sends them to make their own first (src/middleware.ts).
   */
  needsUsername?: boolean;
}

const MAX_AGE = 60 * 60 * 24 * 7; // seconds — drives cookie Max-Age AND the enforced expiry

// Rotation: SESSION_SECRET is comma-separated, newest first — the first
// entry signs, every entry verifies. To rotate, prepend the new secret
// (`SESSION_SECRET="new,old"`) and drop the old one after a MAX_AGE
// window. Dropping every old secret logs every outstanding session out.
const secrets = (env.SESSION_SECRET ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (secrets.length === 0) {
  throw new Error(
    'session: SESSION_SECRET is not set — generate one with `openssl rand -base64 32`',
  );
}

/**
 * A cookie signed with the session's secrets (rotation included), httpOnly
 * and Secure. `Lax` is what lets it come back on a top-level navigation from
 * another site, as a sign-in's return from Google does.
 */
export function signedCookie(name: string, options: { maxAge: number; path?: string }) {
  return createCookie(name, {
    secrets,
    httpOnly: true, // explicit: @remix-run/cookie defaults httpOnly/secure to FALSE
    secure: true,
    sameSite: 'Lax',
    ...options,
  });
}

const cookie = signedCookie('session', { maxAge: MAX_AGE });

const text = new TextEncoder();

/**
 * The AES-GCM keys `seal` and `unseal` use, one per secret in the same
 * order: each derived from its secret with HKDF, so it is never the key
 * that signs.
 */
const sealKeys = Promise.all(
  secrets.map(async (secret) => {
    const base = await crypto.subtle.importKey('raw', text.encode(secret), 'HKDF', false, [
      'deriveKey',
    ]);
    return crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: text.encode('sealed cookie') },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }),
);

const IV_BYTES = 12;

const toBase64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

const fromBase64url = (value: string) =>
  Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (char) =>
    char.charCodeAt(0),
  );

/**
 * Encrypts a value for a cookie whose content the visitor must not read
 * (a signed cookie only keeps it from being changed): AES-GCM under the
 * newest secret, a fresh IV each time, so two seals of one value differ.
 */
export async function seal(value: string): Promise<string> {
  const [key] = await sealKeys;
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key!, text.encode(value));
  const bytes = new Uint8Array(IV_BYTES + sealed.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(sealed), IV_BYTES);
  return toBase64url(bytes);
}

/** What `seal` sealed, or null when no secret in the list sealed it or it was altered. */
export async function unseal(sealed: string): Promise<string | null> {
  let bytes: Uint8Array;
  try {
    bytes = fromBase64url(sealed);
  } catch {
    return null;
  }
  const iv = bytes.slice(0, IV_BYTES);
  const data = bytes.slice(IV_BYTES);
  for (const key of await sealKeys) {
    try {
      const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
      return new TextDecoder().decode(opened);
    } catch {
      // Another secret's, altered, or not a seal at all: try the next one.
    }
  }
  return null;
}

function event(): RequestEvent & { response: ResponseStub } {
  const e = getRequestEvent();
  if (!e) {
    throw new Error(
      'session: no request event — call within a server function, SSR handler, or middleware',
    );
  }
  return e as RequestEvent & { response: ResponseStub };
}

/**
 * The current session, or `null` — absent, tampered, signed by a
 * rotated-out secret, and expired all read the same. Reads the REQUEST's
 * cookie only: a `setSession` in the same request does not read back
 * (the request is what arrived; the response is what you're building).
 */
export async function getSession(): Promise<SessionData | null> {
  const raw = await cookie.parse(event().request.headers.get('cookie'));
  if (!raw) return null;
  try {
    const { data, exp } = JSON.parse(raw) as { data: SessionData; exp: number };
    // Expiry is enforced HERE, server-side: the signed format carries no
    // expiry of its own (the MAC covers the value only), and cookie
    // Max-Age is browser hygiene a client is free to ignore.
    return typeof exp === 'number' && Date.now() < exp * 1000 ? data : null;
  } catch {
    return null;
  }
}

/** Replaces the session (whole-payload write) on the outgoing response. */
export async function setSession(data: SessionData): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  event().response.headers.append(
    'set-cookie',
    await cookie.serialize(JSON.stringify({ data, exp })),
  );
}

/** Expires the session cookie on the outgoing response. */
export async function clearSession(): Promise<void> {
  event().response.headers.append('set-cookie', await cookie.serialize('', { maxAge: 0 }));
}
