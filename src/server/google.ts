// What this server keeps of a member's Google sign-in between its two
// requests (see "Google sign-in" in api_lucky's README): the PKCE verifier
// whose challenge the API was given when the sign-in started, which is the
// only thing that turns the code the browser comes back with into tokens.
//
// It lives in this browser's own cookie (signed, httpOnly, scoped to the
// sign-in's routes, gone in ten minutes like the API's half), so a code that
// lands in any other browser opens nothing.
import { getRequestEvent } from '@solidjs/web';
import type { RequestEvent, ResponseStub } from '@solidjs/web';

import { signedCookie } from './session';

/** Where the sign-in starts and where the API sends the browser back to. */
export const GOOGLE_SIGN_IN_PATH = '/entrar-com-google';
export const GOOGLE_RETURN_PATH = '/entrar-com-google/retorno';

/** As long as the API keeps a sign-in under way (`DomainUserGoogleAuth::Request::TTL`). */
const TTL_SECONDS = 10 * 60;

const cookie = signedCookie('google_sign_in', { maxAge: TTL_SECONDS, path: GOOGLE_SIGN_IN_PATH });

function event(): RequestEvent & { response: ResponseStub } {
  const e = getRequestEvent();
  if (!e) throw new Error('google: no request event — call from a route handler');
  return e as RequestEvent & { response: ResponseStub };
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

/** PKCE's S256 challenge of a verifier: the unpadded base64url of its SHA-256 (RFC 7636). */
export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** A new verifier (32 random bytes, 43 characters), kept in the cookie; answers its challenge. */
export async function keepVerifier(): Promise<string> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  event().response.headers.append('set-cookie', await cookie.serialize(verifier));
  return codeChallenge(verifier);
}

/** The verifier this browser started its sign-in with, once: the cookie goes with the answer. */
export async function takeVerifier(): Promise<string | null> {
  const e = event();
  const verifier = await cookie.parse(e.request.headers.get('cookie'));
  e.response.headers.append('set-cookie', await cookie.serialize('', { maxAge: 0 }));
  return verifier || null;
}
