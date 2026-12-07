import { createJSXDecorator, type Meta, type StoryObj } from 'storybook-solidjs-vite';
import { For } from 'solid-js';
import { expect, fn, waitFor } from 'storybook/test';

import banner from '../assets/demo-trail-banner.svg';
import { courses, exampleVideoUrl, initialProgress } from '../lib/mock-data';
import { courseStats, findLesson, isModuleReleased, lessonKey } from '../lib/progress';
import type { Course } from '../lib/types';
import { CourseCard, PosterCard } from './course-card';
import { CourseCover } from './course-cover';
import { CourseOutline } from './course-outline';
import { LessonNotes } from './lesson-notes';
import { VideoPlayer } from './video-player';

// Course components fed with the example data in src/lib/mock-data.ts —
// the same shapes the API will return.

const course = (id: string): Course => {
  const found = courses.find((item) => item.id === id);
  if (!found) throw new Error(`Curso de exemplo "${id}" não existe em mock-data.ts`);
  return found;
};

const progress = initialProgress();
const statsFor = (id: string) => courseStats(course(id), progress);

const meta = {
  title: 'Cursos/CourseCard',
  component: CourseCard,
  subcomponents: { PosterCard, CourseCover, CourseOutline, VideoPlayer, LessonNotes },
  decorators: [
    createJSXDecorator((Story) => (
      <div class="w-80">
        <Story />
      </div>
    )),
  ],
} satisfies Meta<typeof CourseCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InProgress: Story = {
  args: { course: course('metodo-criador'), stats: statsFor('metodo-criador') },
};

export const NotStarted: Story = {
  args: { course: course('marca-pessoal'), stats: statsFor('marca-pessoal') },
};

export const Completed: Story = {
  args: { course: course('bio-que-converte'), stats: statsFor('bio-que-converte') },
};

/**
 * Locked until the member has the lifetime access: shown in "Disponíveis
 * para você", with what it holds under the title and a lock on the art.
 */
export const Locked: Story = {
  args: { course: course('masterclass-negocio-digital') },
};

export const ComingSoon: Story = {
  args: { course: course('fotografia-mobile') },
};

/** A trail published before its videos: its banner (`banner_asset`) as the cover. */
const noLessons: Course = {
  ...course('marca-pessoal'),
  coverUrl: banner,
  modules: [{ id: 'aulas', title: 'Aulas', lessons: [] }],
};

export const NoLessonsYet: Story = {
  args: { course: noLessons, stats: courseStats(noLessons, progress) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Aulas em breve')).toBeVisible();
  },
};

export const Grid: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <CourseCard course={course('metodo-criador')} stats={statsFor('metodo-criador')} />
      <CourseCard course={course('edicao-de-video')} stats={statsFor('edicao-de-video')} />
      <CourseCard course={course('bio-que-converte')} stats={statsFor('bio-que-converte')} />
      <CourseCard course={course('masterclass-negocio-digital')} />
    </div>
  ),
};

/** A course's modules as portrait posters, as in the Início rows. */
export const Posters: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => {
    const item = course('metodo-criador');
    const done = new Set(progress.completed);
    return (
      <div class="flex gap-3">
        <For each={item.modules}>
          {(module, index) => {
            const finished = () =>
              module.lessons.filter((lesson) => done.has(lessonKey(item.id, lesson.id))).length;
            return (
              <PosterCard
                title={module.title}
                meta={`${module.lessons.length} aulas`}
                number={index() + 1}
                hue={item.hue}
                href={isModuleReleased(module) ? '#' : undefined}
                percent={Math.round((finished() / module.lessons.length) * 100)}
                done={finished() === module.lessons.length}
                locked={!isModuleReleased(module)}
              />
            );
          }}
        </For>
      </div>
    );
  },
};

/** Modules and lessons, with a module that unlocks later (drip). */
export const Outline: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="max-w-2xl">
      <CourseOutline
        course={course('metodo-criador')}
        progress={progress}
        currentLessonId="reaproveitar"
      />
    </div>
  ),
};

/** Poster shown while a lesson has no `videoUrl` from the API yet. */
export const Player: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="max-w-3xl">
      <VideoPlayer
        course={course('metodo-criador')}
        lesson={findLesson(course('metodo-criador'), 'reaproveitar')!.lesson}
      />
    </div>
  ),
};

/** Video.js playing an HLS stream, the format the API sends in `videoUrl`. */
export const PlayerHls: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="max-w-3xl">
      <VideoPlayer
        course={course('metodo-criador')}
        lesson={{
          ...findLesson(course('metodo-criador'), 'reaproveitar')!.lesson,
          videoUrl: 'https://stream.mux.com/BV3YZtogl89mg9VcNBhhnHm02Y34zI1nlMuMQfAbl3dM.m3u8',
        }}
      />
    </div>
  ),
};

// Paths of this Storybook that hold no stream, so both fail to load, as the
// media Worker's 410 does: the first one's token ended (exp=1, in 1970), the
// renewed one's has not (exp in 2100).
const EXPIRED_URL = '/midia-de-exemplo/aula.m3u8?scope=midia-de-exemplo&exp=1&sig=vencida';
const RENEWED_URL = '/midia-de-exemplo/aula.m3u8?scope=midia-de-exemplo&exp=4102444800&sig=nova';
const renewVideoUrl = fn(async () => RENEWED_URL);

/**
 * A lesson left open past its URL's three hours: the stream fails, and the
 * player asks the API for a new URL, once. Here the new one fails too, and
 * not having ended, it is not asked again: the player shows the error.
 */
export const PlayerExpiredUrl: Story = {
  name: 'Player — link expirado',
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  beforeEach: () => {
    renewVideoUrl.mockClear();
  },
  render: () => (
    <div class="max-w-3xl">
      <VideoPlayer
        course={course('metodo-criador')}
        lesson={{
          ...findLesson(course('metodo-criador'), 'reaproveitar')!.lesson,
          videoUrl: EXPIRED_URL,
        }}
        renewVideoUrl={renewVideoUrl}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(renewVideoUrl).toHaveBeenCalledOnce(), { timeout: 10_000 });
    await waitFor(() =>
      expect(canvasElement.querySelector('hlsjs-video')).toHaveAttribute('src', RENEWED_URL),
    );
    // The skin draws its error dialog in its shadow root, out of the canvas
    // queries' reach.
    const skin = canvasElement.querySelector('video-skin');
    await waitFor(
      () => {
        const dialog = skin?.shadowRoot?.querySelector('[role="alertdialog"]');
        expect(dialog).toHaveAttribute('data-open');
        expect(dialog).toHaveTextContent('Algo deu errado.');
      },
      { timeout: 10_000 },
    );
    expect(renewVideoUrl).toHaveBeenCalledOnce();
  },
};

/**
 * A locked course's lesson with the creator's free seconds: the teaser
 * (here 1.5 s of the example stream) stops there and the paywall offers the
 * lifetime access, or the preview again.
 */
export const PlayerTeaser: Story = {
  name: 'Player — prévia',
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('masterclass-negocio-digital') },
  render: () => (
    <div class="max-w-3xl">
      <VideoPlayer
        course={course('masterclass-negocio-digital')}
        lesson={{
          ...findLesson(course('masterclass-negocio-digital'), 'modelo-de-negocio')!.lesson,
          videoUrl: `${exampleVideoUrl}?max_msec=1500`,
        }}
      />
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // The skin's play button is in its shadow root: the media element is played directly.
    const media = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLVideoElement>('hlsjs-video');
      expect(found).not.toBeNull();
      return found!;
    });
    media.muted = true;
    await waitFor(() => media.play(), { timeout: 10_000 });

    await expect(
      await canvas.findByRole('heading', { name: 'A prévia terminou' }, { timeout: 10_000 }),
    ).toBeVisible();
    await expect(media.paused).toBe(true);
    await expect(media.currentTime).toBeLessThan(2);
    await expect(canvas.getByRole('button', { name: 'Desbloquear acesso' })).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: 'Ver a prévia de novo' }));
    await waitFor(() =>
      expect(canvas.queryByRole('heading', { name: 'A prévia terminou' })).toBeNull(),
    );
    await waitFor(() => expect(media.paused).toBe(false));
  },
};

export const Notes: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="max-w-xl">
      <LessonNotes storageKey="storybook:notas" />
    </div>
  ),
};

export const Covers: Story = {
  decorators: [],
  parameters: { layout: 'padded' },
  args: { course: course('metodo-criador') },
  render: () => (
    <div class="grid max-w-3xl grid-cols-3 gap-3">
      <For each={courses}>
        {(item) => (
          <CourseCover
            course={item}
            locked={item.access !== 'liberado'}
            class="aspect-[2/1] rounded-lg"
          />
        )}
      </For>
    </div>
  ),
};
