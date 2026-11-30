import { createEffect, createSignal, onSettled } from 'solid-js';

// Motion for the landing page, driven by signals. Everything here enhances
// what the server already rendered: without JavaScript the page shows whole
// and still.
//
// By the owner's decision this motion plays even with the system's "reduce
// motion" setting on: nothing here (or in the landing page's CSS) reads
// `prefers-reduced-motion`.

type RevealState = 'rendered' | 'waiting' | 'shown';

/**
 * Ref directive: the element rises into place the first time it scrolls into
 * view. `delay` (ms) staggers siblings.
 *
 * What is already on screen when the page settles is left as rendered, so
 * nothing above the fold blinks; only what is still below gets hidden, and
 * then shown by an IntersectionObserver. The look of each state is in
 * src/app.css (`[data-reveal]`).
 */
export function reveal(options: { delay?: number | (() => number | undefined) } = {}) {
  const delay = () => (typeof options.delay === 'function' ? options.delay() : options.delay) ?? 0;
  const [state, setState] = createSignal<RevealState>('rendered');
  let element: HTMLElement | undefined;

  createEffect(
    () => state(),
    (value) => {
      if (element) element.dataset.reveal = value;
    },
  );
  createEffect(delay, (value) => element?.style.setProperty('--reveal-delay', `${value}ms`));

  onSettled(() => {
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    setState('waiting');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setState('shown');
        observer.disconnect();
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  });

  return (next: HTMLElement) => {
    element = next;
  };
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A figure that counts up from zero when it scrolls into view. The server
 * (and anyone without JavaScript) gets the final figure.
 */
export function CountUp(props: {
  value: number;
  /** How the running figure is written; plain digits by default. */
  format?: (value: number) => string;
  /** Milliseconds the count takes. */
  duration?: number;
}) {
  // The figure on screen while counting; undefined shows the real one.
  const [running, setRunning] = createSignal<number>();
  let element: HTMLSpanElement | undefined;

  onSettled(() => {
    if (!element) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const target = props.value;
      const duration = props.duration ?? 1600;
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - start) / duration, 1);
        setRunning(progress < 1 ? Math.round(target * easeOut(progress)) : undefined);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      setRunning(0);
      frame = requestAnimationFrame(tick);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });

  return <span ref={element}>{(props.format ?? String)(running() ?? props.value)}</span>;
}

/**
 * How far an element still is from its resting place as the page scrolls: 1
 * when its top is at the bottom of the viewport, 0 once it has risen to
 * `restAt` (a share of the viewport height) or above. 0 until the page
 * settles, so the server renders the element at rest.
 */
export function createScrollDistance(element: () => HTMLElement | undefined, restAt = 0.2) {
  const [distance, setDistance] = createSignal(0);

  onSettled(() => {
    const update = () => {
      const target = element();
      if (!target) return;
      const height = window.innerHeight;
      const top = target.getBoundingClientRect().top;
      setDistance(Math.min(Math.max((top - height * restAt) / (height * (1 - restAt)), 0), 1));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  });

  return distance;
}

/**
 * Where the pointer is over an element, as CSS lengths from its top-left
 * corner, for a light that follows it. `style` goes on the element (it sets
 * `--pointer-x`/`--pointer-y`, and a 3D tilt toward the pointer) with
 * `onPointerMove` and `onPointerLeave` on the same element. `tilt` is the
 * most it leans, in degrees.
 */
export function createPointerLight(tilt = 7) {
  // x and y in pixels; lean from -1 to 1 on each axis, 0 at rest.
  const [point, setPoint] = createSignal({ x: 0, y: 0, leanX: 0, leanY: 0 });
  return {
    style: () => ({
      '--pointer-x': `${point().x}px`,
      '--pointer-y': `${point().y}px`,
      transform: `perspective(900px) rotateX(${-point().leanY * tilt}deg) rotateY(${point().leanX * tilt}deg)`,
    }),
    onPointerMove: (event: PointerEvent & { currentTarget: HTMLElement }) => {
      const box = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      setPoint({ x, y, leanX: (x / box.width) * 2 - 1, leanY: (y / box.height) * 2 - 1 });
    },
    onPointerLeave: () => setPoint((last) => ({ ...last, leanX: 0, leanY: 0 })),
  };
}

/**
 * Where the pointer is on the window, from -1 to 1 on each axis and eased, so
 * layers at different depths can shift by different amounts (parallax).
 * `{ x: 0, y: 0 }` until the pointer moves.
 */
export function createPointerParallax() {
  const [offset, setOffset] = createSignal({ x: 0, y: 0 });

  onSettled(() => {
    let target = { x: 0, y: 0 };
    let current = { x: 0, y: 0 };
    let frame = 0;
    const step = () => {
      current = {
        x: current.x + (target.x - current.x) * 0.06,
        y: current.y + (target.y - current.y) * 0.06,
      };
      setOffset(current);
      const moving =
        Math.abs(target.x - current.x) > 0.001 || Math.abs(target.y - current.y) > 0.001;
      frame = moving ? requestAnimationFrame(step) : 0;
    };
    const move = (event: PointerEvent) => {
      target = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
      if (!frame) frame = requestAnimationFrame(step);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
    };
  });

  return offset;
}
