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
import { ensureFreshTokens } from './server/lucky';

/** Pages a signed-out visitor may open. `/` is the landing page. */
const PUBLIC_PAGES = ['/', '/entrar', '/recuperar-senha'];

/** Where a member lands: the landing page sells what they already have. */
const MEMBERS_HOME = '/inicio';

/**
 * The BFF's session gate. Before anything renders (so a new cookie still
 * makes it into the response head) it refreshes the member's API tokens
 * when they are about to expire. Then a page load outside PUBLIC_PAGES
 * without a session redirects to `/entrar`, and a member who opens the
 * landing page goes to their home instead.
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

  const signedIn = await ensureFreshTokens();
  if (isPage && !signedIn && !PUBLIC_PAGES.includes(pathname)) {
    // The status and the cookie written above land on this response too.
    return new Response(null, { status: 302, headers: { location: '/entrar' } });
  }
  if (isPage && signedIn && pathname === '/') {
    return new Response(null, { status: 302, headers: { location: MEMBERS_HOME } });
  }
  return next();
};

// createAPIHandler serves the GET/POST/... exports of route modules
// (see src/routes/api) and passes everything else down the chain. It takes
// the request event directly and hands that same event to the handler, with
// the matched params written onto it.
export default [session, createAPIHandler(routes)] satisfies StartMiddleware[];
