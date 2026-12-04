import type { JSX } from '@solidjs/web';

import { buttonVariants } from './ui/button';

/**
 * The link that starts a Google sign-in, styled as an outline button. One
 * route for both who has an account and who has none: the API opens the
 * account the first time, and the member then makes their username. It is
 * a server route, not a page, so rel="external" makes it a full navigation.
 */
export function GoogleButton(props: { children: JSX.Element }) {
  return (
    <a
      href="/entrar-com-google"
      rel="external"
      class={buttonVariants({ variant: 'outline', class: 'w-full' })}
    >
      <GoogleLogo />
      {props.children}
    </a>
  );
}

/** Google's "G", in its own colors (Google's sign-in branding asks for it as is). */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
