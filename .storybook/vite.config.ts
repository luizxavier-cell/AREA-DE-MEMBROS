import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig, type Plugin } from 'vite';
import { imagetools } from 'vite-imagetools';

// Vite config for Storybook only (see .storybook/main.ts). Same compiler and
// styling as the app, without start mode: components compile as plain,
// non-hydratable client code.

const backend = fileURLToPath(new URL('../src/server/backend.ts', import.meta.url));
const mockBackend = fileURLToPath(new URL('../src/server/example-backend.ts', import.meta.url));

/**
 * Without start mode the 'use server' functions in src/lib/api.ts run in the
 * browser, and the BFF module they call reaches the API from a server
 * Storybook doesn't have: stories get the example data behind the same
 * functions instead.
 */
function mockBff(): Plugin {
  return {
    name: 'mock-bff',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved?.id === backend ? mockBackend : null;
    },
  };
}

export default defineConfig({
  plugins: [
    mockBff(),
    tailwindcss(),
    // Resolves the `?w=...&as=picture` image imports, as in the app config.
    imagetools(),
    solid({
      // Serves virtual:solid-env/client (VITE_ vars from env.ts), which
      // src/lib/config.ts reads for the platform name.
      env: true,
      extensions: ['.jsx', '.tsx'],
    }),
    // Components build links with the typed `paths` from src/router.ts,
    // which reads the route manifest this plugin generates.
    fileRoutes(),
  ],
});
