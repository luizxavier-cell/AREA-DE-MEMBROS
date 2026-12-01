import { For, Show, createSignal, createUniqueId, onSettled } from 'solid-js';

import { cn } from '../lib/utils';

// The landing page's scenery: a sky of stars, planets and an astronaut. All
// drawn here (canvas, CSS and one SVG), so the page ships no pictures of its
// own. Everything is decorative and hidden from assistive technology.

/** Where the rocket points on screen, in degrees clockwise from straight up. */
const HEADING = 44;
const FORWARD = {
  x: Math.sin((HEADING * Math.PI) / 180),
  y: -Math.cos((HEADING * Math.PI) / 180),
};

type Star = { x: number; y: number; depth: number; radius: number; phase: number; pace: number; tint: number };
/** Star colors: mostly white, some ice blue, a few warm. */
const TINTS = ['235, 242, 255', '150, 205, 255', '255, 226, 190'];

/**
 * The sky behind the whole page: a fixed canvas of stars at three depths.
 * They twinkle, drift past as the page scrolls (near ones faster), lean away
 * from the pointer, and now and then one falls.
 *
 * `contained` fills its positioned parent instead of the window (the sign-in
 * panel) and stops drawing while that box has no size (the panel is hidden on
 * small screens). There the page does not scroll, so the sky itself slides
 * slowly back along the rocket's heading, near stars faster: the rocket is
 * going somewhere. It is also drawn at up to three device pixels per pixel.
 */
export function Starfield(props: { contained?: boolean }) {
  let canvas: HTMLCanvasElement | undefined;

  onSettled(() => {
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const contained = props.contained ?? false;

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let frame = 0;
    let pointer = { x: 0, y: 0 };
    let eased = { x: 0, y: 0 };
    let falling: { x: number; y: number; life: number } | undefined;
    let nextFall = 2500;

    // The glow of a bright star, painted once per tint and stamped after.
    const halos = TINTS.map((tint) => {
      const halo = document.createElement('canvas');
      halo.width = halo.height = 64;
      const paint = halo.getContext('2d');
      if (!paint) return halo;
      const fade = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
      fade.addColorStop(0, `rgba(${tint}, 0.9)`);
      fade.addColorStop(0.12, `rgba(${tint}, 0.32)`);
      fade.addColorStop(0.45, `rgba(${tint}, 0.07)`);
      fade.addColorStop(1, `rgba(${tint}, 0)`);
      paint.fillStyle = fade;
      paint.fillRect(0, 0, 64, 64);
      return halo;
    });

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, contained ? 3 : 2);
      width = contained ? canvas.clientWidth : window.innerWidth;
      height = contained ? canvas.clientHeight : window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = Array.from({ length: Math.min(Math.round((width * height) / 4200), 480) }, () => {
        const depth = Math.random() ** 2 * 0.85 + 0.15;
        const tint = Math.random();
        return {
          x: Math.random(),
          y: Math.random(),
          depth,
          radius: 0.4 + depth * 1.3,
          phase: Math.random() * Math.PI * 2,
          pace: 0.4 + Math.random() * 1.6,
          tint: tint < 0.7 ? 0 : tint < 0.92 ? 1 : 2,
        };
      });
      if (width > 0 && height > 0) start();
      else stop();
    };

    const start = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const wrap = (value: number, size: number) => ((value % size) + size) % size;

    const draw = (now: number) => {
      const time = now / 1000;
      const scroll = contained ? 0 : window.scrollY;
      const travel = contained ? time * 7 : 0;
      context.clearRect(0, 0, width, height);
      eased = {
        x: eased.x + (pointer.x - eased.x) * 0.05,
        y: eased.y + (pointer.y - eased.y) * 0.05,
      };

      for (const star of stars) {
        const x = wrap(
          star.x * width - (eased.x * 46 + travel * FORWARD.x) * star.depth,
          width,
        );
        const y = wrap(
          star.y * height - scroll * 0.22 * star.depth - (eased.y * 46 + travel * FORWARD.y) * star.depth,
          height,
        );
        // A soft twinkle: stars dim, they do not blink.
        const glow = 0.62 + 0.38 * Math.sin(time * star.pace + star.phase);
        const color = TINTS[star.tint];
        context.fillStyle = `rgba(${color}, ${glow * (0.3 + star.depth * 0.7)})`;
        context.beginPath();
        context.arc(x, y, star.radius, 0, Math.PI * 2);
        context.fill();
        if (star.depth > 0.8) {
          const reach = star.radius * (5 + (star.depth - 0.8) * 30);
          context.globalAlpha = glow * 0.85;
          context.drawImage(halos[star.tint], x - reach, y - reach, reach * 2, reach * 2);
          if (star.depth > 0.93) {
            // The brightest few get the cross a lens draws on a point of light.
            const spike = reach * 1.5;
            context.globalAlpha = glow * 0.5;
            context.strokeStyle = `rgba(${color}, 0.55)`;
            context.lineWidth = 0.6;
            context.beginPath();
            context.moveTo(x - spike, y);
            context.lineTo(x + spike, y);
            context.moveTo(x, y - spike);
            context.lineTo(x, y + spike);
            context.stroke();
          }
          context.globalAlpha = 1;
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
    const observer = contained ? new ResizeObserver(resize) : undefined;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      stop();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
    };
  });

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      class={cn(
        'pointer-events-none size-full',
        props.contained ? 'absolute inset-0' : 'fixed inset-0 -z-10',
      )}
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

/** The logo: the rocket at the size of a line of text. */
function RocketMark(props: { class?: string }) {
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

/**
 * One instant of the flight. `x` and `y` are in percent of the rocket's own
 * size, `roll` in degrees around the heading; `thrust` and `core` stretch the
 * plume and its white-hot core (1 is the cruise length).
 */
type Flight = { x: number; y: number; roll: number; thrust: number; core: number };
const CRUISE: Flight = { x: 0, y: 0, roll: 0, thrust: 1, core: 1 };

/**
 * The rocket's flight as a signal, one value per frame while `stage` is on
 * screen. Nothing loops: slow waves that never line up carry it along its
 * heading (surge), across it (sway) and around it (roll); it leans toward the
 * pointer; and the engine answers the surge, burning longer while the rocket
 * speeds up, under a fast turbulence of its own.
 */
function createFlight(stage: () => HTMLElement | undefined) {
  const [flight, setFlight] = createSignal(CRUISE);

  onSettled(() => {
    const element = stage();
    if (!element) return;
    let frame = 0;
    let pointer = { x: 0, y: 0 };
    let eased = { x: 0, y: 0 };

    const tick = (now: number) => {
      const t = now / 1000;
      eased = {
        x: eased.x + (pointer.x - eased.x) * 0.03,
        y: eased.y + (pointer.y - eased.y) * 0.03,
      };
      const surge = 1.5 * Math.sin(t * 0.42) + 0.8 * Math.sin(t * 0.97 + 1.7);
      // The surge's speed, from -1 to 1: its derivative over its peak.
      const speed = (0.63 * Math.cos(t * 0.42) + 0.776 * Math.cos(t * 0.97 + 1.7)) / 1.406;
      const sway = 1.1 * Math.sin(t * 0.31 + 0.6) + 0.5 * Math.sin(t * 0.83 + 2.4);
      setFlight({
        x: surge * FORWARD.x - sway * FORWARD.y + eased.x * 1.6,
        y: surge * FORWARD.y + sway * FORWARD.x + eased.y * 1.6,
        roll: 1.3 * Math.sin(t * 0.27 + 1.1) + 0.6 * Math.sin(t * 0.71 + 0.3) + eased.x * 2.5,
        thrust:
          1 + 0.12 * speed + 0.05 * Math.sin(t * 31) + 0.035 * Math.sin(t * 47 + 1) + 0.02 * Math.sin(t * 73 + 2),
        core: 1 + 0.08 * speed + 0.06 * Math.sin(t * 59 + 0.5) + 0.04 * Math.sin(t * 97),
      });
      frame = requestAnimationFrame(tick);
    };

    const move = (event: PointerEvent) => {
      pointer = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
    };

    // Flies only while it can be seen (the sign-in panel hides below lg).
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = entry?.isIntersecting ? requestAnimationFrame(tick) : 0;
    });
    observer.observe(element);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', move);
    };
  });

  return flight;
}

// The big rocket is drawn on a 640 grid, nose up, around x = 320.
const HULL =
  'M320 40C348 76 376 140 376 232C376 296 371 350 362 400H278C269 350 264 296 264 232C264 140 292 76 320 40Z';
/** A band across the hull, sagging in the middle as a ring around a cylinder does. */
const band = (y: number, sag = 16) => `M250 ${y}Q320 ${y + sag} 390 ${y}`;
/** The rivets under the lowest seam, following its curve. */
const RIVETS = Array.from({ length: 9 }, (_, index) => 276 + index * 11).map((x) => {
  const along = (x - 250) / 140;
  return { x, y: 385 + 32 * along * (1 - along) };
});
/** The porthole flange's bolts. */
const BOLTS = Array.from({ length: 10 }, (_, index) => (index * Math.PI) / 5 + 0.3).map((angle) => ({
  x: 320 + 36.4 * Math.cos(angle),
  y: 222 + 36.4 * Math.sin(angle),
}));
const SIDE_FIN = 'M268 296C240 330 208 388 196 446L204 462C232 438 258 420 279 404Z';
/** The fin's trailing face: the thickness of the blade. */
const SIDE_FIN_EDGE = 'M204 462C232 438 258 420 279 404V411C258 427 234 446 208 468Z';

/**
 * The sign-in panel's rocket: the logo's silhouette built as a machine. Light
 * comes from its left (the scene's upper left), so the hull turns from a
 * specular streak to a core shadow, with the planet's blue bouncing back on
 * the dark rim. The body is static and painted once; the plume sits in
 * layers of its own, so the flight only moves and stretches what is there.
 */
function RocketHD(props: { class?: string }) {
  const id = createUniqueId();
  const url = (name: string) => `url(#${id}-${name})`;
  let stage: HTMLSpanElement | undefined;
  const flight = createFlight(() => stage);
  const layer = 'absolute inset-0 size-full overflow-visible';
  const plume = cn(layer, 'origin-[50%_68.75%] will-change-transform');

  return (
    <span
      ref={stage}
      aria-hidden="true"
      class={cn('pointer-events-none inline-block aspect-square', props.class)}
    >
      <span
        class="relative block size-full will-change-transform"
        style={{
          transform: `translate(${flight().x.toFixed(3)}%, ${flight().y.toFixed(3)}%) rotate(${(HEADING + flight().roll).toFixed(3)}deg)`,
        }}
      >
        {/* The plume: a wide haze and a long faint trail… */}
        <svg
          viewBox="0 0 640 640"
          fill="none"
          class={plume}
          style={{
            transform: `scaleY(${flight().thrust.toFixed(3)})`,
            opacity: (0.72 + 0.28 * flight().thrust).toFixed(3),
          }}
        >
          <defs>
            <radialGradient id={`${id}-halo`} cx="0" cy="0" r="1" gradientTransform="matrix(84 0 0 150 320 500)" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#7fdcff" stop-opacity="0.55" />
              <stop offset="0.5" stop-color="#3f8dff" stop-opacity="0.2" />
              <stop offset="1" stop-color="#3b6ff0" stop-opacity="0" />
            </radialGradient>
            <linearGradient id={`${id}-trail`} x1="0" y1="440" x2="0" y2="980" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#9fe6ff" stop-opacity="0.3" />
              <stop offset="0.4" stop-color="#5f9dff" stop-opacity="0.1" />
              <stop offset="1" stop-color="#5f9dff" stop-opacity="0" />
            </linearGradient>
            <linearGradient id={`${id}-plume`} x1="0" y1="440" x2="0" y2="720" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#d9f8ff" stop-opacity="0.95" />
              <stop offset="0.22" stop-color="#6fd2ff" stop-opacity="0.75" />
              <stop offset="0.6" stop-color="#3b79f5" stop-opacity="0.3" />
              <stop offset="1" stop-color="#3b6ff0" stop-opacity="0" />
            </linearGradient>
            <filter id={`${id}-soft`} x="180" y="400" width="280" height="640" filterUnits="userSpaceOnUse">
              <feGaussianBlur stdDeviation="14" />
            </filter>
            <filter id={`${id}-blur`} x="240" y="420" width="160" height="340" filterUnits="userSpaceOnUse">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>
          <path d="M298 440 268 980H372L342 440Z" fill={url('trail')} filter={url('soft')} />
          <ellipse cx="320" cy="500" rx="84" ry="150" fill={url('halo')} />
          <path d="M284 440C276 520 300 640 320 720C340 640 364 520 356 440Z" fill={url('plume')} filter={url('blur')} />
        </svg>
        {/* …and the white-hot core, with the shock diamonds of a fast jet. */}
        <svg
          viewBox="0 0 640 640"
          fill="none"
          class={plume}
          style={{ transform: `scaleY(${flight().core.toFixed(3)})` }}
        >
          <defs>
            <linearGradient id={`${id}-core`} x1="0" y1="440" x2="0" y2="612" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#ffffff" />
              <stop offset="0.35" stop-color="#d5f7ff" stop-opacity="0.9" />
              <stop offset="0.75" stop-color="#7fdcff" stop-opacity="0.45" />
              <stop offset="1" stop-color="#7fdcff" stop-opacity="0" />
            </linearGradient>
            <filter id={`${id}-glow`} x="270" y="425" width="100" height="210" filterUnits="userSpaceOnUse">
              <feGaussianBlur stdDeviation="2.4" />
            </filter>
          </defs>
          <g filter={url('glow')}>
            <path d="M298 440C294 490 310 560 320 612C330 560 346 490 342 440Z" fill={url('core')} />
            <ellipse cx="320" cy="470" rx="15" ry="7" fill="#ffffff" fill-opacity="0.95" />
            <ellipse cx="320" cy="506" rx="10.5" ry="5.5" fill="#ffffff" fill-opacity="0.7" />
            <ellipse cx="320" cy="537" rx="7" ry="4" fill="#ffffff" fill-opacity="0.45" />
            <ellipse cx="320" cy="563" rx="4.5" ry="3" fill="#ffffff" fill-opacity="0.25" />
          </g>
        </svg>

        <svg
          viewBox="0 0 640 640"
          fill="none"
          class={cn(
            layer,
            'drop-shadow-[0_0_28px_oklch(0.72_0.14_230/0.35)] [transform:translateZ(0)]',
          )}
        >
          <defs>
            <clipPath id={`${id}-hull-clip`}>
              <path d={HULL} />
            </clipPath>
            <clipPath id={`${id}-glass-clip`}>
              <circle cx="320" cy="222" r="29" />
            </clipPath>
            {/* Painted metal around a cylinder: edge, streak, falloff, core shadow. */}
            <linearGradient id={`${id}-hull`} x1="264" y1="0" x2="376" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#8fa0cf" />
              <stop offset="0.05" stop-color="#d3dcf3" />
              <stop offset="0.2" stop-color="#ffffff" />
              <stop offset="0.36" stop-color="#edf1fb" />
              <stop offset="0.58" stop-color="#b1bcdc" />
              <stop offset="0.78" stop-color="#626ea2" />
              <stop offset="0.91" stop-color="#333d6e" />
              <stop offset="1" stop-color="#28325f" />
            </linearGradient>
            <linearGradient id={`${id}-paint`} x1="264" y1="0" x2="376" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#2b86d6" />
              <stop offset="0.07" stop-color="#62d2f6" />
              <stop offset="0.22" stop-color="#d2f8ff" />
              <stop offset="0.38" stop-color="#6ed4ff" />
              <stop offset="0.62" stop-color="#2d78de" />
              <stop offset="0.86" stop-color="#18379a" />
              <stop offset="1" stop-color="#122874" />
            </linearGradient>
            <linearGradient id={`${id}-tip`} x1="296" y1="0" x2="344" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#9aa7d2" />
              <stop offset="0.3" stop-color="#ffffff" />
              <stop offset="0.7" stop-color="#8490bd" />
              <stop offset="1" stop-color="#2d3766" />
            </linearGradient>
            <linearGradient id={`${id}-aft`} x1="0" y1="40" x2="0" y2="400" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#0b1440" stop-opacity="0" />
              <stop offset="0.72" stop-color="#0b1440" stop-opacity="0" />
              <stop offset="1" stop-color="#0b1440" stop-opacity="0.38" />
            </linearGradient>
            <linearGradient id={`${id}-fin`} x1="205" y1="380" x2="282" y2="400" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#b0efff" />
              <stop offset="0.35" stop-color="#4fb2f2" />
              <stop offset="1" stop-color="#1b3fae" />
            </linearGradient>
            <linearGradient id={`${id}-fin-dark`} x1="205" y1="380" x2="282" y2="400" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#2f6ad8" />
              <stop offset="0.5" stop-color="#17358f" />
              <stop offset="1" stop-color="#0b1a58" />
            </linearGradient>
            <linearGradient id={`${id}-blade`} x1="311" y1="0" x2="329" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#c2f3ff" />
              <stop offset="0.3" stop-color="#58b6f4" />
              <stop offset="0.65" stop-color="#2a62d4" />
              <stop offset="1" stop-color="#142e88" />
            </linearGradient>
            <linearGradient id={`${id}-metal`} x1="290" y1="192" x2="350" y2="252" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#ffffff" />
              <stop offset="0.45" stop-color="#aab6dc" />
              <stop offset="1" stop-color="#434f88" />
            </linearGradient>
            <linearGradient id={`${id}-bevel`} x1="296" y1="198" x2="344" y2="246" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#2c3667" />
              <stop offset="0.55" stop-color="#7582b4" />
              <stop offset="1" stop-color="#e9eefb" />
            </linearGradient>
            <radialGradient id={`${id}-glass`} cx="0" cy="0" r="1" gradientTransform="matrix(40 28 -28 40 306 206)" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#a6f0ff" />
              <stop offset="0.3" stop-color="#3f86f0" />
              <stop offset="0.62" stop-color="#132a8a" />
              <stop offset="1" stop-color="#040824" />
            </radialGradient>
            <linearGradient id={`${id}-gloss`} x1="0" y1="193" x2="0" y2="226" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#ffffff" stop-opacity="0.5" />
              <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
            </linearGradient>
            <linearGradient id={`${id}-engine`} x1="278" y1="0" x2="362" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#3c4573" />
              <stop offset="0.24" stop-color="#aab4da" />
              <stop offset="0.5" stop-color="#4b558a" />
              <stop offset="1" stop-color="#0e1436" />
            </linearGradient>
            <linearGradient id={`${id}-heat`} x1="0" y1="414" x2="0" y2="440" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#7fdcff" stop-opacity="0" />
              <stop offset="1" stop-color="#9fe9ff" stop-opacity="0.7" />
            </linearGradient>
            <filter id={`${id}-b1`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.2" />
            </filter>
            <filter id={`${id}-b3`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" />
            </filter>
            <filter id={`${id}-grain`} x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3" />
              <feColorMatrix values="0 0 0 0 0.04  0 0 0 0 0.07  0 0 0 0 0.2  0.9 0 0 0 -0.34" />
            </filter>
          </defs>

          {/* Side fins, behind the hull: the lit one, then its twin in shadow */}
          <path d={SIDE_FIN} fill={url('fin')} />
          <path d={SIDE_FIN_EDGE} fill="#102a82" />
          <path d="M268 296C240 330 208 388 196 446" stroke="#e2fbff" stroke-opacity="0.85" stroke-width="1.6" stroke-linecap="round" />
          <g transform="translate(640 0) scale(-1 1)">
            <path d={SIDE_FIN} fill={url('fin-dark')} />
            <path d={SIDE_FIN_EDGE} fill="#070f3c" />
            <path d="M268 296C240 330 208 388 196 446L204 462" stroke="#63ccff" stroke-opacity="0.7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </g>

          {/* Engine: the tail skirt, then the bell, hot at the lip */}
          <path d="M278 400H362L357 414H283Z" fill={url('engine')} />
          <path d="M298 414H342C346 424 352 433 358 440H282C288 433 294 424 298 414Z" fill={url('engine')} />
          <path d="M298 414H342C346 424 352 433 358 440H282C288 433 294 424 298 414Z" fill={url('heat')} />
          <path d="M295 421.5H345M290 430.5H350" stroke="#070b26" stroke-opacity="0.55" stroke-width="1.2" />
          <path d="M283 414H357" stroke="#070b26" stroke-opacity="0.6" stroke-width="1.4" />
          <ellipse cx="320" cy="440" rx="38" ry="3.6" fill="#e6fbff" />

          {/* Hull */}
          <path d={HULL} fill={url('hull')} />
          <g clip-path={url('hull-clip')}>
            {/* Painted nose and tail stripe; a bare metal tip */}
            <path d="M250 30H390V148Q320 164 250 148Z" fill={url('paint')} />
            <path d="M250 30H390V62Q320 70 250 62Z" fill={url('tip')} />
            <path d="M250 62Q320 70 390 62" stroke="#0b1440" stroke-opacity="0.45" stroke-width="1.2" />
            <path d="M250 352Q320 368 390 352V365Q320 381 250 365Z" fill={url('paint')} />
            {/* The cone's lip casts a shadow on the body */}
            <path d={band(153)} stroke="#0b1440" stroke-opacity="0.3" stroke-width="9" filter={url('b3')} />
            {/* Seams, each a dark gap over a lit bevel */}
            <path d={band(148)} stroke="#0b1440" stroke-opacity="0.6" stroke-width="1.6" />
            <path d={band(150.2)} stroke="#ffffff" stroke-opacity="0.65" stroke-width="1" />
            <path d={band(296)} stroke="#0b1440" stroke-opacity="0.34" stroke-width="1.3" />
            <path d={band(298)} stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.9" />
            <path d={band(378)} stroke="#0b1440" stroke-opacity="0.38" stroke-width="1.3" />
            <path d={band(380)} stroke="#ffffff" stroke-opacity="0.45" stroke-width="0.9" />
            <For each={RIVETS}>
              {(rivet) => (
                <>
                  <circle cx={rivet.x} cy={rivet.y} r="1.5" fill="#4d5a90" />
                  <circle cx={rivet.x - 0.45} cy={rivet.y - 0.45} r="0.55" fill="#ffffff" fill-opacity="0.7" />
                </>
              )}
            </For>
            {/* A long seam and a service hatch on the shaded side */}
            <path d="M347 164V296" stroke="#0b1440" stroke-opacity="0.22" stroke-width="1" />
            <rect x="340" y="310" width="19" height="27" rx="4" stroke="#0b1440" stroke-opacity="0.4" stroke-width="1.1" />
            <rect x="341.2" y="311.2" width="19" height="27" rx="4" stroke="#ffffff" stroke-opacity="0.22" stroke-width="0.8" />
            <circle cx="355" cy="323.5" r="1.3" fill="#0b1440" fill-opacity="0.5" />
            {/* Darker toward the tail, where the fins shade it */}
            <path d={HULL} fill={url('aft')} />
            {/* Gloss: a specular streak down the lit side */}
            <path d="M303 70C286 126 281 186 281 232C281 300 285 350 291 394" stroke="#ffffff" stroke-opacity="0.9" stroke-width="3.2" stroke-linecap="round" filter={url('b1')} />
            {/* The planet's light on the dark rim: a wide bounce, a thin edge */}
            <path d="M320 40C348 76 376 140 376 232C376 296 371 350 362 400" stroke="#4fc0ff" stroke-opacity="0.75" stroke-width="13" filter={url('b3')} />
            <path d="M320 40C348 76 376 140 376 232C376 296 371 350 362 400" stroke="#b5ecff" stroke-opacity="0.8" stroke-width="1.6" />
            {/* Paint grain */}
            <rect x="260" y="36" width="120" height="368" filter={url('grain')} opacity="0.16" />
          </g>

          {/* Porthole: its shadow, a bolted flange, the bevel down to the glass */}
          <circle cx="322" cy="225" r="42" fill="#0b1440" fill-opacity="0.45" filter={url('b3')} />
          <circle cx="320" cy="222" r="40" fill={url('metal')} />
          <circle cx="320" cy="222" r="40" stroke="#0b1440" stroke-opacity="0.35" stroke-width="0.8" />
          <For each={BOLTS}>
            {(bolt) => (
              <>
                <circle cx={bolt.x} cy={bolt.y} r="1.9" fill="#3b4780" />
                <circle cx={bolt.x - 0.55} cy={bolt.y - 0.55} r="0.7" fill="#ffffff" fill-opacity="0.75" />
              </>
            )}
          </For>
          <circle cx="320" cy="222" r="33" fill={url('bevel')} />
          <circle cx="320" cy="222" r="29" fill={url('glass')} />
          <g clip-path={url('glass-clip')}>
            {/* What the glass mirrors: the planet's limb below, the sky's light above */}
            <ellipse cx="324" cy="262" rx="40" ry="20" fill="#4fb8ff" fill-opacity="0.5" filter={url('b3')} />
            <path d="M286 247Q322 236 356 250" stroke="#c9f3ff" stroke-opacity="0.55" stroke-width="1.2" filter={url('b1')} />
            <ellipse cx="316" cy="207" rx="25" ry="14" fill={url('gloss')} />
            <circle cx="335" cy="236" r="1.1" fill="#ffffff" fill-opacity="0.8" />
            <circle cx="327" cy="214" r="0.8" fill="#ffffff" fill-opacity="0.6" />
          </g>
          <path d="M299 213a23 23 0 0 1 17-16" stroke="#ffffff" stroke-opacity="0.92" stroke-width="4.2" stroke-linecap="round" />
          <circle cx="320" cy="222" r="29" stroke="#040824" stroke-opacity="0.7" stroke-width="1.5" />

          {/* The fin that faces us, edge on */}
          <path d="M320 338C315 362 312 400 311 436H329C328 400 325 362 320 338Z" fill={url('blade')} />
          <path d="M320 338C315 362 312 400 311 436" stroke="#ecfdff" stroke-opacity="0.8" stroke-width="1" stroke-linecap="round" />
        </svg>
      </span>
    </span>
  );
}

/**
 * The brand's rocket, drawn in code and shaded as a solid: a lit side and a
 * dark side on the hull, a glass porthole, fins at three depths, an ion flame.
 * It flies up and to the right.
 *
 * `hd` is the rocket for a large stage (the sign-in panel): the same
 * silhouette built as a machine, with painted metal, seams and rivets, a
 * bolted porthole that mirrors the planet below, an engine bell and a plume
 * with shock diamonds. It keeps its size and cruises instead of swaying: it
 * drifts along and across its heading, rolls a degree or two, leans toward
 * the pointer, and burns longer as it speeds up.
 */
export function Rocket(props: { class?: string; hd?: boolean }) {
  return (
    <Show when={props.hd} fallback={<RocketMark class={props.class} />}>
      <RocketHD class={props.class} />
    </Show>
  );
}
