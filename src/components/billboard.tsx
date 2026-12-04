import { Show, type ParentProps } from 'solid-js';

import type { Course } from '../lib/types';
import { cn } from '../lib/utils';
import { CourseBackdrop } from './course-cover';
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
