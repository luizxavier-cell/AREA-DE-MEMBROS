import { Show } from 'solid-js';
import { FileText, Lock, Play, RotateCcw } from 'lucide';

import type { Course, Lesson } from '../lib/types';
import { formatClock } from '../lib/utils';
import { paths } from '../router';
import { courseIcons } from './course-cover';
import { HlsVideo } from './hls-video';
import { Button, buttonVariants } from './ui/button';
import { Icon } from './ui/icon';
import { UnlockButton } from './unlock';

type VideoPlayerProps = {
  course: Course;
  lesson: Lesson;
  /**
   * Asks the API to sign the lesson's URL again. Its media token ends three
   * hours after it was signed, and the media Worker then refuses it (410):
   * the player asks for a new one and goes on where it stopped.
   */
  renewVideoUrl?: () => Promise<string | null>;
};

/**
 * The lesson's media area. With a `videoUrl` (an HLS `.m3u8` manifest from the
 * API) it plays the stream in Video.js; without one it shows a poster in the
 * course colors, which is what the example data renders. A `videoUrl` that is
 * a teaser (the creator's free seconds, for a member without access) stops
 * there, behind the paywall.
 */
export function VideoPlayer(props: VideoPlayerProps) {
  return (
    <div class="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-sm ring-1 ring-border">
      <Show
        when={props.lesson.videoUrl}
        fallback={<Poster course={props.course} lesson={props.lesson} />}
      >
        {(src) => (
          <HlsVideo
            src={src()}
            onExpired={props.renewVideoUrl}
            placeholder={(note) => (
              <Poster course={props.course} lesson={props.lesson} note={note} />
            )}
            paywall={(replay) => (
              <TeaserPaywall course={props.course} lesson={props.lesson} onReplay={replay} />
            )}
          />
        )}
      </Show>
    </div>
  );
}

/**
 * Where a teaser ends: the free seconds are over. A locked course offers its
 * way in, the lifetime access, which once paid opens this same lesson.
 */
function TeaserPaywall(props: { course: Course; lesson: Lesson; onReplay: () => void }) {
  const locked = () => props.course.access === 'bloqueado';
  // Sized by the player, not the screen: a phone's player has room for the
  // title and the buttons only.
  return (
    <div class="dark @container size-full bg-black/85 text-center text-foreground backdrop-blur-sm">
      <div class="flex size-full flex-col items-center justify-center gap-3 p-4 @md:gap-4 @md:p-6">
        <span class="flex size-12 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20 @max-lg:hidden">
          <Icon icon={Lock} class="size-5" />
        </span>
        <div class="max-w-md space-y-1">
          <h2 class="text-lg font-semibold text-balance @md:text-xl">A prévia terminou</h2>
          <p class="text-sm text-muted-foreground @max-md:hidden">
            {locked()
              ? 'Desbloqueie o acesso vitalício para assistir a esta aula inteira e a todos os cursos.'
              : 'Esta aula ainda não está no seu acesso.'}
          </p>
        </div>
        <div class="flex flex-wrap justify-center gap-2">
          <Show when={locked()}>
            <UnlockButton
              class={buttonVariants({ size: 'sm' })}
              next={String(paths.cursos(props.course.id).aulas(props.lesson.id))}
            />
          </Show>
          <Button variant="outline" size="sm" onClick={() => props.onReplay()}>
            <Icon icon={RotateCcw} />
            Ver a prévia de novo
          </Button>
        </div>
      </div>
    </div>
  );
}

function Poster(props: { course: Course; lesson: Lesson; note?: string }) {
  const isReading = () => props.lesson.kind === 'texto';
  return (
    <div
      class="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white"
      style={{
        'background-image': `radial-gradient(120% 120% at 0% 0%, oklch(0.5 0.1 ${props.course.hue}) 0%, oklch(0.2 0.05 ${(props.course.hue + 10) % 360}) 70%)`,
      }}
    >
      <div class="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.18)_1px,transparent_0)] bg-size-[22px_22px]" />
      <Icon
        icon={courseIcons[props.course.icon]}
        strokeWidth={1}
        class="absolute -right-6 -bottom-6 size-48 text-white/10"
      />
      <Show
        when={!isReading()}
        fallback={
          <span class="relative flex size-16 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur">
            <Icon icon={FileText} class="size-7" />
          </span>
        }
      >
        <span class="relative flex size-16 items-center justify-center rounded-full bg-white text-black shadow-lg sm:size-20">
          <Icon icon={Play} class="size-7 translate-x-0.5 fill-current sm:size-8" />
        </span>
      </Show>
      <div class="relative max-w-lg space-y-1">
        <p class="text-lg font-semibold text-balance sm:text-xl">{props.lesson.title}</p>
        <p class="text-sm text-white/70">
          {props.note ??
            (isReading()
              ? 'Aula em texto — leia o conteúdo abaixo'
              : `Vídeo · ${formatClock(props.lesson.durationSec)}`)}
        </p>
      </div>
    </div>
  );
}
