import { createUniqueId, type ParentProps } from 'solid-js';

import { Planet, Rocket, Starfield } from './space';
import { ThemeToggle } from './theme-toggle';

/**
 * Split sign-in layout (shadcn login "split brand"): the form column comes
 * first in the markup, so tab order starts at the form; the panel beside it
 * is decorative and hidden below lg.
 *
 * The panel is the brand's rocket in high definition over the landing's
 * outer space (`dark luxe`, whatever the page's theme): nebula clouds and
 * stars sliding by, a planet's lit horizon rising from below, a ringed one
 * and a moon far off. One light, from the upper left, falls on all of it.
 * All drawn in code, so it stays sharp on any screen.
 */
export function AuthLayout(props: ParentProps) {
  return (
    <div class="grid min-h-svh lg:grid-cols-2">
      <div class="flex flex-col gap-4 p-6 md:p-10">
        <div class="flex justify-end">
          <ThemeToggle />
        </div>
        <div class="flex flex-1 items-center justify-center">
          <div class="w-full max-w-sm">{props.children}</div>
        </div>
        <p class="text-center text-xs text-balance text-muted-foreground">
          Ao acessar, você concorda com os{' '}
          <a href="#" class="underline underline-offset-4 hover:text-primary">
            Termos de uso
          </a>{' '}
          e a{' '}
          <a href="#" class="underline underline-offset-4 hover:text-primary">
            Política de privacidade
          </a>
          .
        </p>
      </div>

      <div
        aria-hidden="true"
        class="dark luxe relative isolate hidden overflow-hidden border-l bg-background lg:col-start-2 lg:row-start-1 lg:block"
      >
        <DeepSpace />
        <Starfield contained />
        <Planet hue={200} ring class="absolute top-[9%] right-[11%] w-14 xl:w-[4.5rem]" />
        <Planet hue={285} moon class="absolute top-[24%] left-[12%] w-8 opacity-75 xl:w-10" />
        <Horizon />

        <div class="absolute inset-0 flex items-center justify-center pb-[12%]">
          <div class="relative w-[min(50%,28rem)]">
            {/* The light the engine throws on the dust around it. */}
            <div class="absolute -inset-[35%] translate-x-[-9%] translate-y-[9%] rounded-full bg-[radial-gradient(closest-side,oklch(0.8_0.13_225/0.2),oklch(0.7_0.15_245/0.07)_55%,transparent)]" />
            <Rocket hd class="relative w-full" />
          </div>
        </div>

        {/* The lens: darker toward the corners. */}
        <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_52%,oklch(0.04_0.03_265/0.62))]" />
      </div>
    </div>
  );
}

/**
 * The sky's color, under the stars: the far light at the upper left, a blue
 * nebula where the rocket flies and a violet one beside it, then clouds of
 * noise over them and a fine grain, which keeps such wide gradients from
 * banding.
 */
function DeepSpace() {
  const id = createUniqueId();

  return (
    <>
      <div
        class="absolute inset-0"
        style={{
          background: [
            'radial-gradient(70% 45% at 8% 0%, oklch(0.62 0.1 225 / 0.3), transparent 70%)',
            'radial-gradient(75% 50% at 46% 44%, oklch(0.5 0.14 248 / 0.42), transparent 72%)',
            'radial-gradient(60% 42% at 92% 30%, oklch(0.42 0.16 295 / 0.3), transparent 70%)',
            'linear-gradient(180deg, oklch(0.075 0.035 268), oklch(0.115 0.05 262))',
          ].join(', '),
        }}
      />
      <svg
        class="absolute inset-0 size-full opacity-70 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_42%,black_30%,transparent)]"
        preserveAspectRatio="none"
      >
        <filter
          id={`${id}-clouds`}
          x="0"
          y="0"
          width="1"
          height="1"
          color-interpolation-filters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.0032 0.0045"
            numOctaves="5"
            seed="11"
          />
          {/* Blue to violet from one channel, how thick the cloud is from another. */}
          <feColorMatrix values="0 0 0.9 0 -0.12  0.55 0 0 0 0.18  0 0 0 0 1  0 2.4 0 0 -1.02" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id}-clouds)`} />
      </svg>
      <svg class="absolute inset-0 size-full opacity-20 mix-blend-overlay">
        <filter
          id={`${id}-grain`}
          x="0"
          y="0"
          width="1"
          height="1"
          color-interpolation-filters="sRGB"
        >
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="5" />
          <feColorMatrix values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id}-grain)`} />
      </svg>
    </>
  );
}

/**
 * The planet under the rocket: only its limb shows, a wide arc along the
 * foot of the panel. Lit from the left, in night to the right, with streaks
 * of cloud and an atmosphere that glows on both sides of the edge.
 */
function Horizon() {
  const id = createUniqueId();

  return (
    <div
      class="absolute top-[83%] left-1/2 aspect-square w-[220%] -translate-x-1/2 rounded-full"
      style={{
        background:
          'linear-gradient(100deg, oklch(0.5 0.15 240) 27%, oklch(0.36 0.14 252) 46%, oklch(0.13 0.06 265) 70%)',
        'box-shadow':
          '0 -1px 3px oklch(0.94 0.06 210 / 0.75), 0 -6px 26px oklch(0.84 0.11 218 / 0.5), 0 -20px 90px oklch(0.7 0.15 232 / 0.38), 0 -50px 220px oklch(0.58 0.17 248 / 0.3)',
      }}
    >
      <div class="absolute inset-0 overflow-hidden rounded-full">
        <svg
          class="absolute inset-x-0 top-0 h-[14%] w-full opacity-55 [mask-image:linear-gradient(black_35%,transparent)]"
          preserveAspectRatio="none"
        >
          <filter
            id={`${id}-weather`}
            x="0"
            y="0"
            width="1"
            height="1"
            color-interpolation-filters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.0045 0.024"
              numOctaves="4"
              seed="23"
            />
            <feColorMatrix values="0 0 0 0 0.86  0 0 0 0 0.95  0 0 0 0 1  2.6 0 0 0 -1.1" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#${id}-weather)`} />
        </svg>
        {/* Night, past the terminator. */}
        <div class="absolute inset-0 bg-[linear-gradient(100deg,transparent_40%,oklch(0.06_0.04_266/0.9)_66%)]" />
      </div>
      {/* The air, seen edge on: brightest at the limb, thinning inward. */}
      <div class="absolute inset-0 rounded-full shadow-[inset_0_2px_5px_oklch(0.95_0.05_205/0.7),inset_0_14px_34px_oklch(0.82_0.12_218/0.42),inset_0_50px_110px_oklch(0.66_0.15_236/0.3)]" />
    </div>
  );
}
