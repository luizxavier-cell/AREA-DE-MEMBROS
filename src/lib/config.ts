// Platform identity. VITE_APP_NAME is validated and baked in at build time
// (see env.ts); everything else here is the Creator's static profile — swap
// it for an API read once the backend exists.
import { env } from 'virtual:solid-env/client';

export const platform = {
  name: env.VITE_APP_NAME,
  /** The checkout page the landing page sells to; undefined until set. */
  checkoutUrl: env.VITE_CHECKOUT_URL,
  /** Demo build (VITE_DEMO): example data, and no sign-in needed. */
  demo: env.VITE_DEMO,
  creator: {
    name: 'Luiz Xavier',
    role: 'Gestor de tráfego e mentor',
  },
  supportEmail: 'suporte@exemplo.com',
} as const;
