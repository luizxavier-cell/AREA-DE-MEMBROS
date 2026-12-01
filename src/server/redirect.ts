/**
 * A plain 302 for a route handler: unlike Response.redirect() its headers
 * stay writable, so the cookies written during the request go out with it,
 * and a relative location keeps whatever host the visitor used.
 */
export function redirectTo(location: string) {
  return new Response(null, { status: 302, headers: { location } });
}
