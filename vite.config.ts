import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig } from 'vitest/config';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import { imagetools } from 'vite-imagetools';

const backend = fileURLToPath(new URL('./src/server/backend.ts', import.meta.url));
const exampleBackend = fileURLToPath(new URL('./src/server/example-backend.ts', import.meta.url));

/**
 * The demo build (VITE_DEMO=true, see env.ts): the BFF serves the example
 * data in place of the API, by the same swap Storybook makes. Decided when
 * the build runs, so a normal build carries no example backend at all.
 */
function demoBackend(): Plugin {
  let demo = false;
  return {
    name: 'demo-backend',
    enforce: 'pre',
    configResolved(config) {
      demo = config.env.VITE_DEMO === 'true';
    },
    async resolveId(source, importer, options) {
      if (!demo) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved?.id === backend ? exampleBackend : null;
    },
  };
}

export default defineConfig({
  // Turnkey streaming SSR: no index.html and no entry files — the plugin
  // generates the entries around src/App.tsx, wrapped in src/Document.tsx.
  // `vite build` emits client assets to dist/client and the request handler
  // to dist/server, plus the Node server (dist/server/node.js) `pnpm start` runs.
  plugins: [
    demoBackend(),
    // Tailwind CSS v4 (the styling layer the shadcn-style components in
    // src/components/ui are written against). Theme tokens live in src/app.css.
    tailwindcss(),
    // Build-time image variants (`?w=...&format=...&as=picture` imports), the
    // Vite counterpart of next/image. Results are cached in node_modules/.cache.
    imagetools(),
    solid({
      start: {
        middleware: './src/middleware.ts',
        // Emit dist/server/node.js: a ready-to-run Node server (static
        // assets + the handler). Other platforms import dist/server/server.js.
        nodeServer: true,
        // Typed env is on by convention: ./env.ts is probed automatically.
        // (Set the top-level `env: false` option to opt out.)
      },
      // Set to false for a static shell + API server: pages render on the
      // client while server functions, sessions, and API routes keep working.
      ssr: true,
      // Dev-only: capture control at /__solid/diagnostics (see AGENTS.md).
      diagnostics: true,
      // The serverSetup module runs in the handler graph before any dispatch:
      // it registers the router's single-flight collector.
      serverFunctions: { serverSetup: './src/server-config.ts' },
      // `extensions` makes @solidjs/vite-plugin also compile the `?pick=` route
      // modules the fileRoutes plugin emits (their ids end in a query string).
      extensions: ['.jsx', '.tsx'],
    }),
    // `httpMethods` also scans route modules for GET/POST/... exports (API
    // routes); handler modules never enter the client bundle.
    fileRoutes({ httpMethods: true, types: true }),
  ],
  // The player is imported on demand, which Vite's dependency scan can't see;
  // discovering it mid-session would force a reload on the first video lesson.
  optimizeDeps: {
    include: [
      '@videojs/html/i18n/locales/pt-BR/register',
      '@videojs/html/video/player',
      '@videojs/html/video/skin',
      '@videojs/html/media/hlsjs-video',
    ],
  },
  server: {
    port: 3000,
  },
  test: {
    globals: false,
    setupFiles: ['./vitest-setup.ts'],
    // Separate projects because they need different halves of the framework:
    // component tests run in a DOM against the browser build, server-runtime
    // tests (the session suite) run in node against the real server build,
    // and every story runs as a browser test.
    projects: [
      {
        extends: true,
        test: {
          name: 'client',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', 'src/lib/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'server',
          // environment:'node' projects get the server posture from the
          // plugin automatically (server conditions, framework inlined).
          environment: 'node',
          include: ['src/server/**/*.test.ts'],
          alias: [
            // Tests run outside the turnkey server: the plugin's env module
            // is stubbed with the same contract (live process.env reads).
            {
              find: 'virtual:solid-env/server',
              replacement: fileURLToPath(
                new URL('./vitest-env-server-stub.ts', import.meta.url),
              ),
            },
          ],
        },
      },
      {
        // @storybook/addon-vitest: each story renders in headless Chromium and
        // runs its play function and a11y checks. It extends Storybook's own
        // Vite config (the client compile, no start mode), not this one, and
        // it has to live here: the addon looks for its project in the
        // vite.config at the package root. Agents run it with
        // `storybook tools test run` (see AGENTS.md).
        extends: './.storybook/vite.config.ts',
        plugins: [
          storybookTest({ configDir: fileURLToPath(new URL('./.storybook', import.meta.url)) }),
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
  build: {
    target: 'esnext',
    // Tailwind v4's browser floor. With the esnext default the CSS minifier
    // drops -webkit-backdrop-filter, and iOS before 18 loses the glass blur.
    cssTarget: ['safari16.4', 'chrome111', 'firefox128'],
    assetsInlineLimit: 0,
  },
});
