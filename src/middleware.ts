// The server middleware chain (wired via `start.middleware` in
// vite.config.ts). Each function is `(event, next) => Response`: the request
// is `event.request`, and `next()` takes no arguments — assign
// `event.request` before calling it to hand a different request downstream.
// Per-request render inputs (`event.nonce`, `event.renderMode`) go on the
// event before `next()` too, since the page render runs inside it. The chain
// fronts every request the server dispatches — page renders, server function
// calls, and API routes alike — and runs inside the request-event scope, so
// getRequestEvent() and the session helpers work here exactly as in
// application code.
import type { StartMiddleware } from '@solidjs/vite-plugin';
import { createAPIHandler } from 'filesystem-routing/api';
import routes from 'virtual:file-routes';

import { platform } from './lib/config';
import { GOOGLE_RETURN_PATH, GOOGLE_SIGN_IN_PATH } from './server/google';
import { ensureFreshTokens, needsUsername } from './server/lucky';

/** Where a visitor opens an account. A member already has one. */
const SIGN_UP_PAGE = '/criar-conta';

/**
 * Pages a signed-out visitor may open. `/` is the landing page; the Google
 * routes start a sign-in and take it back.
 */
const PUBLIC_PAGES = [
  '/',
  '/entrar',
  SIGN_UP_PAGE,
  '/recuperar-senha',
  GOOGLE_SIGN_IN_PATH,
  GOOGLE_RETURN_PATH,
];

/** Where a member lands: the landing page sells what they already have. */
const MEMBERS_HOME = '/inicio';

/**
 * Where a member who came in with Google makes their username, the first
 * time: until they do, every members' page sends them here.
 */
const USERNAME_PAGE = '/nome-de-usuario';

const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

/**
 * The BFF's session gate. Before anything renders (so a new cookie still
 * makes it into the response head) it refreshes the member's API tokens
 * when they are about to expire. Then, for a page load:
 *
 * - signed out, a page outside PUBLIC_PAGES redirects to `/entrar`;
 * - signed in with the placeholder username of a Google sign-up, a page
 *   outside PUBLIC_PAGES redirects to USERNAME_PAGE, and `/` too;
 * - signed in otherwise, `/`, SIGN_UP_PAGE and USERNAME_PAGE go to their home.
 *
 * Server function calls pass through with whatever session they have; the
 * API's own 401 sends the member to `/entrar` from there (src/server/lucky.ts).
 *
 * The demo build (VITE_DEMO) has no gate: its data is the example data, so
 * every page opens without signing in, and `/` stays the landing page.
 */
const session: StartMiddleware = async (event, next) => {
  if (platform.demo) return next();

  const { pathname } = new URL(event.request.url);
  const isPage =
    event.request.method === 'GET' &&
    (event.request.headers.get('accept') ?? '').includes('text/html');

  // The status and any cookie written here land on the redirects below too.
  const signedIn = await ensureFreshTokens();
  if (!isPage) return next();
  const isPublic = PUBLIC_PAGES.includes(pathname);

  if (!signedIn) return isPublic ? next() : redirect('/entrar');
  if (await needsUsername()) {
    return pathname === USERNAME_PAGE || (isPublic && pathname !== '/')
      ? next()
      : redirect(USERNAME_PAGE);
  }
  if (['/', SIGN_UP_PAGE, USERNAME_PAGE].includes(pathname)) return redirect(MEMBERS_HOME);
  return next();
};

// createAPIHandler serves the GET/POST/... exports of route modules
// (see src/routes/api) and passes everything else down the chain. It takes
// the request event directly and hands that same event to the handler, with
// the matched params written onto it.
export default [session, createAPIHandler(routes)] satisfies StartMiddleware[];
