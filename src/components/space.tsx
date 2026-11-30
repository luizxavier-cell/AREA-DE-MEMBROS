import { Show, createUniqueId, onSettled } from 'solid-js';

import { cn } from '../lib/utils';

// The landing page's scenery: a sky of stars, planets and an astronaut. All
// drawn here (canvas, CSS and one SVG), so the page ships no pictures of its
// own. Everything is decorative and hidden from assistive technology.

type Star = { x: number; y: number; depth: number; radius: number; phase: number; pace: number; tint: number };

/**
 * The sky behind the whole page: a fixed canvas of stars at three depths.
 * They twinkle, drift past as the page scrolls (near ones faster), lean away
 * from the pointer, and now and then one falls.
 */
export function Starfield() {
  let canvas: HTMLCanvasElement | undefined;

  onSettled(() => {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let frame = 0;
    let pointer = { x: 0, y: 0 };
    let eased = { x: 0, y: 0 };
    let falling: { x: number; y: number; life: number } | undefined;
    let nextFall = 2500;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = Array.from({ length: Math.min(Math.round((width * height) / 4200), 480) }, () => {
        const depth = Math.random() ** 2 * 0.85 + 0.15;
        return {
          x: Math.random(),
          y: Math.random(),
          depth,
          radius: 0.4 + depth * 1.3,
          phase: Math.random() * Math.PI * 2,
          pace: 0.4 + Math.random() * 1.6,
          tint: Math.random(),
        };
      });
    };

    const wrap = (value: number, size: number) => ((value % size) + size) % size;

    const draw = (now: number) => {
      const time = now / 1000;
      context.clearRect(0, 0, width, height);
      eased = {
        x: eased.x + (pointer.x - eased.x) * 0.05,
        y: eased.y + (pointer.y - eased.y) * 0.05,
      };

      for (const star of stars) {
        const x = wrap(star.x * width - eased.x * 46 * star.depth, width);
        const y = wrap(
          star.y * height - window.scrollY * 0.22 * star.depth - eased.y * 46 * star.depth,
          height,
        );
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(time * star.pace + star.phase));
        // Mostly white, some ice blue, a few warm.
        const color = star.tint < 0.7 ? '235, 242, 255' : star.tint < 0.92 ? '150, 205, 255' : '255, 226, 190';
        context.fillStyle = `rgba(${color}, ${glow * (0.3 + star.depth * 0.7)})`;
        context.beginPath();
        context.arc(x, y, star.radius, 0, Math.PI * 2);
        context.fill();
        if (star.depth > 0.86) {
          context.fillStyle = `rgba(${color}, ${glow * 0.12})`;
          context.beginPath();
          context.arc(x, y, star.radius * 4, 0, Math.PI * 2);
          context.fill();
        }
      }

      if (!falling && now > nextFall) {
        falling = { x: Math.random() * width * 0.8 + width * 0.2, y: Math.random() * height * 0.4, life: 0 };
      }
      if (falling) {
        falling.life += 0.022;
        const headX = falling.x - falling.life * 420;
        const headY = falling.y + falling.life * 210;
        const trail = context.createLinearGradient(headX, headY, headX + 150, headY - 75);
        const fade = Math.sin(Math.min(falling.life, 1) * Math.PI);
        trail.addColorStop(0, `rgba(210, 235, 255, ${fade})`);
        trail.addColorStop(1, 'rgba(210, 235, 255, 0)');
        context.strokeStyle = trail;
        context.lineWidth = 1.6;
        context.beginPath();
        context.moveTo(headX, headY);
        context.lineTo(headX + 150, headY - 75);
        context.stroke();
        if (falling.life >= 1) {
          falling = undefined;
          nextFall = now + 3500 + Math.random() * 5000;
        }
      }

      frame = requestAnimationFrame(draw);
    };

    const move = (event: PointerEvent) => {
      pointer = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
    };

    resize();
    frame = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
    };
  });

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 -z-10 size-full"
    />
  );
}

type PlanetProps = {
  /** Hue (0–360) of the lit side. */
  hue: number;
  /** Size and position: the planet is a square of this element's width. */
  class?: string;
  /** A ring around it, tilted toward the viewer. */
  ring?: boolean;
  /** A small moon going around it. */
  moon?: boolean;
};

/**
 * A planet made of CSS: a sphere lit from the top left, with cloud bands
 * sliding across it (so it seems to turn), an atmosphere, and optionally a
 * ring in real 3D (half behind the sphere, half in front) and a moon in orbit.
 */
export function Planet(props: PlanetProps) {
  const ring = (front: boolean) => (
    <div
      class="absolute -inset-[42%] rounded-full"
      style={{
        background: `radial-gradient(closest-side, transparent 58%, oklch(0.9 0.07 ${props.hue} / 0.75) 60%, oklch(0.78 0.1 ${props.hue + 30} / 0.2) 70%, oklch(0.88 0.08 ${props.hue} / 0.6) 76%, transparent 82%)`,
        transform: 'rotateX(74deg)',
        'clip-path': front ? 'inset(50% 0 0 0)' : undefined,
      }}
    />
  );

  return (
    <div aria-hidden="true" class={cn('pointer-events-none aspect-square', props.class)}>
      <div class="relative size-full -rotate-[16deg] transform-3d">
        <Show when={props.ring}>{ring(false)}</Show>
        <div
          class="absolute inset-0 overflow-hidden rounded-full"
          style={{
            background: `radial-gradient(circle at 30% 26%, oklch(0.88 0.1 ${props.hue}) 0%, oklch(0.58 0.16 ${props.hue + 18}) 34%, oklch(0.26 0.1 ${props.hue + 36}) 68%, oklch(0.08 0.04 ${props.hue + 40}) 100%)`,
            'box-shadow': `0 0 90px -8px oklch(0.65 0.17 ${props.hue} / 0.55), inset -0.6em -0.6em 2.2em oklch(0 0 0 / 0.75), inset 0.15em 0.15em 0.6em oklch(1 0 0 / 0.35)`,
          }}
        >
          <div
            class="planet-spin h-full w-[200%] opacity-45 mix-blend-overlay"
            style={{
              background:
                'repeating-linear-gradient(96deg, transparent 0 7%, rgb(255 255 255 / 0.5) 9% 11%, transparent 14% 19%, rgb(0 0 0 / 0.45) 22% 25%)',
            }}
          />
        </div>
        <Show when={props.ring}>{ring(true)}</Show>
        <Show when={props.moon}>
          <div class="orbit absolute -inset-[30%]">
            <div
              class="absolute top-1/2 left-0 size-[9%] rounded-full"
              style={{
                background:
                  'radial-gradient(circle at 32% 30%, oklch(0.95 0.01 260), oklch(0.5 0.03 260) 60%, oklch(0.15 0.02 260))',
              }}
            />
          </div>
        </Show>
      </div>
    </div>
  );
}

/**
 * An astronaut adrift, drawn as one SVG: white suit, a visor that mirrors the
 * sky, a tether trailing off. Give it a width; it keeps its proportions.
 */
export function Astronaut(props: { class?: string }) {
  // The page draws more than one, and a gradient inside a hidden copy paints
  // nothing: each copy gets ids of its own.
  const id = createUniqueId();
  const suit = `url(#${id}-suit)`;
  const shade = `url(#${id}-shade)`;
  const visor = `url(#${id}-visor)`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 320"
      fill="none"
      class={cn('pointer-events-none drop-shadow-[0_0_40px_oklch(0.7_0.15_230/0.45)]', props.class)}
    >
      <defs>
        <linearGradient id={`${id}-suit`} x1="60" y1="20" x2="190" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="0.55" stop-color="#dfe6f7" />
          <stop offset="1" stop-color="#8f9cc4" />
        </linearGradient>
        <linearGradient id={`${id}-shade`} x1="80" y1="100" x2="170" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#c3cde8" />
          <stop offset="1" stop-color="#6b78a6" />
        </linearGradient>
        <radialGradient id={`${id}-visor`} cx="0" cy="0" r="1" gradientTransform="matrix(52 34 -30 46 100 62)" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#7fe3ff" />
          <stop offset="0.38" stop-color="#3b6ff0" />
          <stop offset="0.75" stop-color="#1a1f6b" />
          <stop offset="1" stop-color="#070a2a" />
        </radialGradient>
      </defs>

      {/* Tether, trailing off behind */}
      <path
        d="M150 190c40 10 62 36 58 70s-34 50-70 56"
        stroke="#9fb1e6"
        stroke-opacity="0.55"
        stroke-width="3"
        stroke-linecap="round"
        stroke-dasharray="2 9"
      />

      {/* Backpack */}
      <rect x="62" y="112" width="116" height="118" rx="26" fill={shade} />

      {/* Legs and boots */}
      <g transform="rotate(10 100 250)">
        <rect x="84" y="208" width="34" height="74" rx="17" fill={suit} />
        <rect x="80" y="266" width="42" height="26" rx="12" fill="#55629a" />
      </g>
      <g transform="rotate(-14 142 250)">
        <rect x="124" y="208" width="34" height="70" rx="17" fill={suit} />
        <rect x="120" y="262" width="42" height="26" rx="12" fill="#55629a" />
      </g>

      {/* Arm waving, behind the body */}
      <g transform="rotate(-38 168 136)">
        <rect x="158" y="70" width="30" height="78" rx="15" fill={suit} />
        <circle cx="173" cy="68" r="17" fill="#55629a" />
      </g>

      {/* Body */}
      <rect x="74" y="118" width="92" height="112" rx="34" fill={suit} />
      {/* Chest panel */}
      <rect x="96" y="150" width="48" height="34" rx="8" fill="#1b2152" />
      <circle cx="108" cy="162" r="4" fill="#62e0ff" />
      <circle cx="121" cy="162" r="4" fill="#b08bff" />
      <rect x="103" y="172" width="34" height="4" rx="2" fill="#62e0ff" fill-opacity="0.7" />

      {/* Other arm, in front */}
      <g transform="rotate(24 72 140)">
        <rect x="56" y="128" width="30" height="76" rx="15" fill={suit} />
        <circle cx="71" cy="208" r="17" fill="#55629a" />
      </g>

      {/* Neck ring and helmet */}
      <rect x="88" y="108" width="64" height="18" rx="9" fill="#55629a" />
      <circle cx="120" cy="66" r="56" fill={suit} />
      <ellipse cx="122" cy="68" rx="41" ry="36" fill={visor} />
      {/* What the visor mirrors: a glint, a far planet, two stars */}
      <path d="M94 54c6-12 18-19 31-20" stroke="#fff" stroke-opacity="0.75" stroke-width="5" stroke-linecap="round" />
      <circle cx="140" cy="80" r="9" fill="#b9a2ff" fill-opacity="0.75" />
      <ellipse cx="140" cy="80" rx="15" ry="3.5" transform="rotate(-18 140 80)" stroke="#e6dcff" stroke-opacity="0.8" stroke-width="1.5" />
      <circle cx="108" cy="84" r="1.6" fill="#fff" />
      <circle cx="126" cy="56" r="1.2" fill="#fff" />
      {/* Helmet ear piece */}
      <rect x="60" y="56" width="12" height="24" rx="6" fill="#55629a" />
    </svg>
  );
}

/**
 * The brand's rocket, drawn as one SVG and shaded as a solid: a lit side and
 * a dark side on the hull, a glass porthole, fins at three depths. It flies
 * up and to the right, swaying in 3D, over a flickering ion flame.
 */
export function Rocket(props: { class?: string }) {
  const id = createUniqueId();

  return (
    <span aria-hidden="true" class={cn('pointer-events-none inline-block aspect-square', props.class)}>
      <svg viewBox="0 0 64 64" fill="none" class="rocket-sway size-full overflow-visible">
        <defs>
          <linearGradient id={`${id}-hull`} x1="20" y1="0" x2="44" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#b9c6ea" />
            <stop offset="0.35" stop-color="#ffffff" />
            <stop offset="0.7" stop-color="#c3cdea" />
            <stop offset="1" stop-color="#5f6da6" />
          </linearGradient>
          <linearGradient id={`${id}-nose`} x1="21" y1="0" x2="43" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#4fc3ee" />
            <stop offset="0.35" stop-color="#9bedff" />
            <stop offset="1" stop-color="#1f4fc4" />
          </linearGradient>
          <linearGradient id={`${id}-fin`} x1="12" y1="34" x2="52" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#6fd6ff" />
            <stop offset="1" stop-color="#1b3fae" />
          </linearGradient>
          <radialGradient id={`${id}-glass`} cx="0" cy="0" r="1" gradientTransform="matrix(7 5 -5 7 29.5 23.5)" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#8fe9ff" />
            <stop offset="0.55" stop-color="#2c5fe0" />
            <stop offset="1" stop-color="#0a1146" />
          </radialGradient>
          <linearGradient id={`${id}-flame`} x1="32" y1="47" x2="32" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.4" stop-color="#7fe3ff" />
            <stop offset="1" stop-color="#3b6ff0" stop-opacity="0" />
          </linearGradient>
        </defs>

        {/* Ion flame */}
        <path class="flame" d="M26.5 47Q32 68 37.5 47Z" fill={`url(#${id}-flame)`} />
        {/* Side fins, behind the hull */}
        <path d="M22.5 32 11 49l11.5-3.5Z" fill={`url(#${id}-fin)`} />
        <path d="M41.5 32 53 49l-11.5-3.5Z" fill="#1b3fae" />
        {/* Hull */}
        <path d="M32 3c12 10 14.5 26 10 42H22C17.5 29 20 13 32 3Z" fill={`url(#${id}-hull)`} />
        <path d="M32 3c5 4.2 8.5 9.2 10.4 15H21.6C23.5 12.2 27 7.2 32 3Z" fill={`url(#${id}-nose)`} />
        {/* Porthole */}
        <circle cx="32" cy="26" r="7.5" fill="#dfe8ff" />
        <circle cx="32" cy="26" r="5.5" fill={`url(#${id}-glass)`} />
        <path d="M28.5 24.5a4 4 0 0 1 3-2.5" stroke="#fff" stroke-opacity="0.85" stroke-width="1.2" stroke-linecap="round" />
        {/* Front fin and nozzle */}
        <path d="M30.5 36h3l1 12h-5Z" fill={`url(#${id}-fin)`} />
        <rect x="25.5" y="44" width="13" height="4" rx="1.5" fill="#4b5894" />
      </svg>
    </span>
  );
}
