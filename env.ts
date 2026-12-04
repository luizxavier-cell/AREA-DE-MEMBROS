import * as v from 'valibot';

// The typed env schema (probed by the plugin from the project root): plain
// objects of Standard Schema validators — valibot here, but zod, arktype, or
// any compliant library works, even mixed per key.
//
// `server` vars come through `virtual:solid-env/server` (server modules only;
// importing it from client code fails the build) and are read from
// process.env at BOOT, validated then: secrets rotate without a rebuild and
// never appear in build artifacts. `client` vars must carry the public
// VITE_ prefix and come through `virtual:solid-env/client` as validated values
// baked into the bundle. Generated types land in solid-env.d.ts.
export default {
  server: {
    // Comma-separated, newest first — see src/server/session.ts for the
    // rotation story. Generate one: `openssl rand -base64 32`.
    SESSION_SECRET: v.pipe(v.string(), v.minLength(32)),
    // The backend (api_lucky). This server is the members area's BFF: the
    // browser only ever talks to it, and it is the one that calls the API —
    // see src/server/lucky.ts. The three API vars are optional here so tests
    // and Storybook (which never call the API) run without them; the first
    // API call fails naming whichever is missing.
    API_URL: v.optional(v.pipe(v.string(), v.url())),
    // The CreatorChannel this members area belongs to. Its domain users sign
    // in here, and its trails are the courses.
    CREATOR_CHANNEL_ID: v.optional(v.pipe(v.string(), v.uuid())),
    // The channel's API token (`bloom_sk_…`), issued by the creator for a
    // self-hosted (api_only) channel. Sent as X-Edge-Secret, it lets the API
    // count each visitor by their own IP (X-Visitor-IP) instead of this
    // server's. Shown once when issued: keep it out of the client.
    BLOOM_SPACE_TOKEN: v.optional(v.pipe(v.string(), v.startsWith('bloom_sk_'))),
    // This site's public address (`https://membros.example.com`), where the
    // API sends the browser back from a Google sign-in. Optional: without it
    // the address the request came to is used, in https when the proxy in
    // front of this server says so (X-Forwarded-Proto). The API only takes a
    // host of the channel (its custom domain) in https, or localhost.
    SITE_URL: v.optional(v.pipe(v.string(), v.url())),
  },
  client: {
    VITE_APP_NAME: v.optional(v.pipe(v.string(), v.minLength(1)), 'Scale Legacy'),
    // Where the landing page's main button sends a visitor to buy access
    // (the checkout page). Without it the button leads to the sign-in page.
    VITE_CHECKOUT_URL: v.optional(v.pipe(v.string(), v.url())),
    // Demo build: `true` shows the platform with the example data instead of
    // the API, and every page opens without signing in (see vite.config.ts
    // and src/middleware.ts). For presenting it while the API is not ready;
    // never in production.
    VITE_DEMO: v.optional(
      v.pipe(
        v.picklist(['true', 'false']),
        v.transform((value) => value === 'true'),
      ),
      'false',
    ),
  },
};
