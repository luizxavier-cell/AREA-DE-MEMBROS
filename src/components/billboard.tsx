import { For, Show, createMemo, type ParentProps } from 'solid-js';

import type { Course } from '../lib/types';
import { cn } from '../lib/utils';
import { CourseBackdrop, CourseCover } from './course-cover';
import { Progress } from './ui/misc';

/**
 * The big course banner at the top of Início and of a course page: the art
 * fills the right side and fades into the page background under the copy
 * at the left, as in a streaming app.
 *
 * A trail's banner (`coverUrl`) is the creator's own 16:9 picture, often
 * with its title and an offer drawn in, so it is never cropped: on large
 * screens (from `xl`, where the copy leaves its drawing alone) it fades in
 * the same way, kept at 16:9; on phones and narrow, tiled windows it sits
 * whole above the copy, its foot fading into the page.
 */
export function Billboard(
  props: ParentProps<{ course: Pick<Course, 'hue' | 'icon' | 'coverUrl'>; class?: string }>,
) {
  return (
    <Show
      when={props.course.coverUrl}
      fallback={
        <section
          class={cn(
            'relative isolate flex items-end pt-52 pb-10 md:min-h-[min(80svh,44rem)] md:items-center md:pt-24 md:pb-20',
            props.class,
          )}
        >
          <CourseBackdrop course={props.course} />
          <div class="w-full px-4 sm:px-6 lg:px-12">
            <div class="flex max-w-xl flex-col items-start gap-5">{props.children}</div>
          </div>
        </section>
      }
    >
      {(src) => (
        <section
          class={cn(
            // From xl the section is at least as tall as the 16:9 art beside
            // the 15rem sidebar: 72% of the rest, 9/16 of that.
            'relative isolate flex flex-col pb-10 sm:px-6 sm:pt-6 md:pt-10 lg:px-12 xl:min-h-[calc((100vw-15rem)*0.405)] xl:flex-row xl:items-center xl:px-0 xl:pt-24 xl:pb-20',
            props.class,
          )}
        >
          <CourseBackdrop course={props.course} whole class="max-xl:hidden" />
          <img
            src={src()}
            alt=""
            class="aspect-video w-full mask-b-from-85% object-cover sm:max-w-3xl xl:hidden"
          />
          <div class="w-full px-4 pt-6 sm:px-0 xl:px-12 xl:pt-0">
            <div class="flex max-w-xl flex-col items-start gap-5">{props.children}</div>
          </div>
        </section>
      )}
    </Show>
  );
}

type WallCourse = Pick<Course, 'id' | 'category' | 'hue' | 'icon' | 'coverUrl'>;

/**
 * The billboard of the lifetime access, for a member with no course yet:
 * one payment opens every course, so it shows them all, not one. Their
 * covers make a wall: on phones and narrow, tiled windows it sits above
 * the copy, its foot fading into the page; on desktops it stands beside
 * the copy, never under it, turned a little toward it.
 */
export function OfferBillboard(props: ParentProps<{ courses: WallCourse[]; class?: string }>) {
  return (
    <section
      class={cn(
        // From xl as tall as Billboard's 16:9 art, so the page below it
        // does not move when the member's first course opens.
        'relative isolate flex flex-col pb-10 sm:px-6 sm:pt-6 md:pt-10 lg:px-12 lg:grid lg:grid-cols-[26rem_minmax(0,1fr)] lg:items-center lg:gap-10 xl:min-h-[calc((100vw-15rem)*0.405)] xl:pt-24 xl:pb-20 2xl:grid-cols-[36rem_minmax(0,1fr)] 2xl:gap-16',
        props.class,
      )}
    >
      <CoverWall
        courses={props.courses}
        class="px-4 pt-4 mask-b-from-70% sm:max-w-2xl sm:px-0 sm:pt-0 lg:order-last lg:max-w-none lg:mask-none"
      />
      <div class="w-full px-4 pt-6 sm:px-0 xl:pt-0">
        <div class="flex max-w-xl flex-col items-start gap-5">{props.children}</div>
      </div>
    </section>
  );
}

/**
 * The most covers the wall draws. The copy beside it counts every course,
 * so the wall has no counter of its own that the copy's would contradict.
 */
const WALL_TILES = 6;

/**
 * The covers side by side, each whole (a trail's banner has its title drawn
 * in), in two or three columns, every other one half a tile lower. A
 * generated cover shows only its icon: the tiles are small, and the copy
 * beside the wall names the courses. Decorative.
 */
function CoverWall(props: { courses: WallCourse[]; class?: string }) {
  const columns = createMemo(() => {
    const shown = props.courses.slice(0, WALL_TILES);
    const count = shown.length === 1 ? 1 : shown.length <= 4 ? 2 : 3;
    return Array.from({ length: count }, (_, column) =>
      shown.filter((_, index) => index % count === column),
    );
  });

  return (
    <div aria-hidden="true" class={cn('pointer-events-none', props.class)}>
      <div class="flex w-full gap-3 lg:origin-right lg:transform-[perspective(1800px)_rotateY(-14deg)_rotateX(5deg)_rotateZ(-2deg)_scale(1.08)] xl:gap-4">
        <For each={columns()}>
          {(column, index) => (
            <div class="flex min-w-0 flex-1 flex-col gap-3 xl:gap-4">
              <Show when={index() % 2 === 1}>
                <div class="aspect-[32/9] shrink-0" />
              </Show>
              <For each={column}>
                {(course) => (
                  <CourseCover
                    course={course}
                    compact
                    // The generated art's icon grows with the tile, not fixed for a poster's.
                    class="aspect-video shrink-0 rounded-lg shadow-xl ring-1 shadow-black/30 ring-foreground/10 [&_svg]:aspect-square [&_svg]:h-[42%] [&_svg]:w-auto"
                  />
                )}
              </For>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

/** "Continuar" / "Mais informações" button styles for a billboard. */
export const billboardButton = {
  primary:
    'inline-flex h-10 items-center gap-2 rounded-md bg-brand px-5 text-sm font-semibold text-primary-foreground transition-[filter] outline-none hover:brightness-95 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-11 md:px-6 md:text-base dark:hover:brightness-110 [&_svg]:size-5',
  secondary:
    'inline-flex h-10 items-center gap-2 rounded-md bg-foreground/8 px-5 text-sm font-semibold ring-1 ring-foreground/10 backdrop-blur-sm transition-colors outline-none ring-inset hover:bg-foreground/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-11 md:px-6 md:text-base [&_svg]:size-5',
};

/** Small uppercase kicker above a billboard title. */
export function Eyebrow(props: ParentProps) {
  return (
    <p class="text-xs font-semibold tracking-[0.14em] text-foreground/80 uppercase">
      {props.children}
    </p>
  );
}

/** Progress line with its caption, for a course already started. */
export function BillboardProgress(props: { percent: number; caption: string; label: string }) {
  return (
    <div class="flex w-full max-w-sm items-center gap-3">
      <Progress value={props.percent} class="h-1 bg-foreground/15" aria-label={props.label} />
      <span class="shrink-0 text-xs text-muted-foreground tabular-nums">{props.caption}</span>
    </div>
  );
}
