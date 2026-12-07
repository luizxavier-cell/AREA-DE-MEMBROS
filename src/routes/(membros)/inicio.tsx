import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { For, Match, Show, Switch, createMemo } from 'solid-js';
import { Info, Layers, LockOpen, Play, RotateCcw } from 'lucide';

import {
  Billboard,
  BillboardProgress,
  Eyebrow,
  OfferBillboard,
  billboardButton,
} from '../../components/billboard';
import { CourseCard } from '../../components/course-card';
import { Rail } from '../../components/rail';
import { OfferNote, UnlockButton } from '../../components/unlock';
import { Icon } from '../../components/ui/icon';
import { Empty } from '../../components/ui/misc';
import { getCourses, getMember, getOffer, getProgress } from '../../lib/api';
import { platform } from '../../lib/config';
import { courseStats, type CourseStats, type CourseStatus } from '../../lib/progress';
import type { Course, Progress } from '../../lib/types';
import { formatDate, formatDuration, greeting, plural } from '../../lib/utils';
import { paths } from '../../router';

export const route = {
  preload: () => {
    void getMember();
    void getCourses();
    void getProgress();
    void getOffer();
  },
} satisfies RouteDefinition;

// Courses in progress first, then not started, then finished.
const statusOrder: Record<CourseStatus, number> = {
  'em-andamento': 0,
  'nao-iniciado': 1,
  concluido: 2,
};

type Entry = { course: Course; stats: CourseStats };

export default function Home() {
  const member = createMemo(() => getMember());
  const courses = createMemo(() => getCourses());
  const progress = createMemo(() => getProgress());

  const enrolled = createMemo(() =>
    courses()
      .filter((course) => course.access === 'liberado')
      .map((course) => ({ course, stats: courseStats(course, progress()) }))
      .toSorted((a, b) => statusOrder[a.stats.status] - statusOrder[b.stats.status]),
  );

  const storefront = createMemo(() => courses().filter((course) => course.access !== 'liberado'));

  // With no course in the plan, what the lifetime access unlocks. With
  // more than one, the billboard sells them together: featuring one of them
  // would read as selling that one alone.
  const locked = createMemo(() => storefront().filter((course) => course.access === 'bloqueado'));
  const bundle = createMemo(() => enrolled().length === 0 && locked().length > 1);

  // Otherwise the billboard features a course: the one studied last, else
  // one in progress, else the first not started, else the first released.
  // With nothing released yet, the only locked course, which it offers the
  // access to, else one on its way.
  const featured = createMemo((): Entry | undefined => {
    const list = enrolled();
    if (list.length === 0) {
      const offer = storefront().find((course) => course.access === 'bloqueado') ?? storefront()[0];
      return offer && { course: offer, stats: courseStats(offer, progress()) };
    }
    return (
      list.find(
        (entry) =>
          entry.course.id === progress().lastCourseId && entry.stats.status !== 'concluido',
      ) ??
      list.find((entry) => entry.stats.status !== 'concluido') ??
      list[0]
    );
  });

  // Last studied first, then the other courses in progress.
  const watching = createMemo(() => {
    const last = progress().lastCourseId;
    return enrolled()
      .filter((entry) => entry.stats.status === 'em-andamento')
      .toSorted((a, b) => Number(b.course.id === last) - Number(a.course.id === last));
  });

  // Every trail of the plan side by side in one row, in the order the creator
  // made them, each with its banner as the cover: their lessons are on the
  // course page.
  const mine = createMemo(() =>
    courses()
      .filter((course) => course.access === 'liberado')
      .map((course) => ({ course, stats: courseStats(course, progress()) })),
  );

  return (
    <>
      <Title>{`Início · ${platform.name}`}</Title>

      <Switch fallback={<NoCourses />}>
        <Match when={bundle()}>
          <HomeOffer courses={locked()} progress={progress()} username={member().username} />
        </Match>
        <Match when={featured()}>
          {(entry) => <HomeBillboard entry={entry()} username={member().username} />}
        </Match>
      </Switch>

      <div class="flex flex-col gap-6 md:gap-8">
        <Show when={watching().length > 0}>
          <Rail title="Continuar assistindo">
            <For each={watching()} keyed={(entry) => entry.course.id}>
              {(entry) => (
                <CourseCard
                  course={entry().course}
                  stats={entry().stats}
                  class="w-64 sm:w-72 lg:w-80"
                  href={
                    entry().stats.resume
                      ? String(
                          paths.cursos(entry().course.id).aulas(entry().stats.resume!.lesson.id),
                        )
                      : undefined
                  }
                  meta={
                    entry().stats.resume
                      ? `Próxima: ${entry().stats.resume!.lesson.title}`
                      : undefined
                  }
                />
              )}
            </For>
          </Rail>
        </Show>

        <Show when={mine().length > 0}>
          <Rail title="Meus cursos" href={String(paths.cursos())}>
            <For each={mine()} keyed={(entry) => entry.course.id}>
              {(entry) => (
                <CourseCard
                  course={entry().course}
                  stats={entry().stats}
                  class="w-64 sm:w-72 lg:w-80"
                />
              )}
            </For>
          </Rail>
        </Show>

        <Show when={storefront().length > 0}>
          {/* Beside the plan's rows, a row of its own; alone on the page, a
              grid as wide as the page, so the tiles fill it. */}
          <Show
            when={mine().length > 0}
            fallback={
              <section aria-labelledby="disponiveis" class="space-y-4 px-4 sm:px-6 lg:px-12">
                <h2 id="disponiveis" class="text-lg font-semibold tracking-tight md:text-xl">
                  Disponíveis para você
                </h2>
                <div class="grid gap-x-3 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                  <For each={storefront()} keyed={(course) => course.id}>
                    {(course) => <CourseCard course={course()} />}
                  </For>
                </div>
              </section>
            }
          >
            <Rail title="Disponíveis para você">
              <For each={storefront()} keyed={(course) => course.id}>
                {(course) => <CourseCard course={course()} class="w-64 sm:w-72 lg:w-80" />}
              </For>
            </Rail>
          </Show>
        </Show>
      </div>
    </>
  );
}

function HomeBillboard(props: { entry: Entry; username: string }) {
  const course = () => props.entry.course;
  const stats = () => props.entry.stats;
  const lessonCount = () => course().modules.reduce((n, module) => n + module.lessons.length, 0);
  const inPlan = () => course().access === 'liberado';
  const kicker = () => {
    if (course().access === 'em-breve') return 'Em breve';
    if (!inPlan()) return 'Em destaque';
    return stats().status === 'em-andamento' ? 'Continue de onde parou' : 'Bons estudos';
  };

  return (
    <Billboard course={course()}>
      <Eyebrow>
        Olá, @{props.username}! {kicker()}
      </Eyebrow>
      <div class="space-y-3">
        <h1 class="text-4xl font-bold tracking-tight text-balance md:text-5xl lg:text-6xl">
          {course().title}
        </h1>
        <p class="text-sm text-muted-foreground">
          {course().level} ·{' '}
          {lessonCount() === 0
            ? 'Aulas em breve'
            : `${plural(lessonCount(), 'aula', 'aulas')} · ${formatDuration(stats().durationSec)}`}
        </p>
      </div>
      <p class="text-base text-pretty text-foreground/85 md:text-lg">{course().subtitle}</p>
      <Show
        when={inPlan()}
        fallback={
          <OfferActions
            course={course()}
            next={
              stats().resume
                ? String(paths.cursos(course().id).aulas(stats().resume!.lesson.id))
                : undefined
            }
          />
        }
      >
        <div class="flex flex-wrap gap-3">
          <Show when={stats().resume}>
            {(resume) => (
              <a
                href={String(paths.cursos(course().id).aulas(resume().lesson.id))}
                class={billboardButton.primary}
              >
                <Show
                  when={stats().status === 'concluido'}
                  fallback={<Icon icon={Play} class="fill-current" />}
                >
                  <Icon icon={RotateCcw} />
                </Show>
                {stats().status === 'em-andamento'
                  ? 'Continuar'
                  : stats().status === 'concluido'
                    ? 'Rever'
                    : 'Começar'}
              </a>
            )}
          </Show>
          <a href={String(paths.cursos(course().id))} class={billboardButton.secondary}>
            <Icon icon={Info} />
            Mais informações
          </a>
        </div>
        <Show when={stats().status === 'em-andamento'}>
          <div class="w-full space-y-2">
            <BillboardProgress
              percent={stats().percent}
              caption={`${stats().done} de ${plural(stats().total, 'aula', 'aulas')}`}
              label={`Progresso em ${course().title}`}
            />
            <Show when={stats().resume}>
              {(resume) => (
                <p class="truncate text-sm text-muted-foreground">
                  Próxima: <span class="text-foreground">{resume().lesson.title}</span>
                </p>
              )}
            </Show>
          </div>
        </Show>
      </Show>
    </Billboard>
  );
}

// "A, B e C", as a sentence in Portuguese says it.
const listFormat = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** The most course names the offer spells out; past it, "e mais N cursos". */
const NAMED = 4;

/**
 * The billboard while no course is in the member's plan and several are
 * locked: one payment unlocks them all, so it offers them together, with
 * what they hold in all and every name, beside the wall of their covers.
 */
function HomeOffer(props: { courses: Course[]; progress: Progress; username: string }) {
  const stats = createMemo(() =>
    props.courses.map((course) => courseStats(course, props.progress)),
  );
  const lessons = () => stats().reduce((sum, course) => sum + course.total, 0);
  const duration = () => stats().reduce((sum, course) => sum + course.durationSec, 0);

  // The names as one sentence, the courses' own in bold.
  const names = createMemo(() => {
    const titles = props.courses.map((course) => course.title);
    const named = titles.length > NAMED ? titles.slice(0, NAMED - 1) : titles;
    const rest = titles.length - named.length;
    let element = 0;
    return listFormat
      .formatToParts(rest > 0 ? [...named, `mais ${plural(rest, 'curso', 'cursos')}`] : named)
      .map((part) => ({
        text: part.value,
        title: part.type === 'element' && element++ < named.length,
      }));
  });

  // Once paid, "Começar a assistir" opens the first course where it starts.
  const next = () => {
    const first = props.courses[0]!;
    const resume = stats()[0]?.resume;
    return resume
      ? String(paths.cursos(first.id).aulas(resume.lesson.id))
      : String(paths.cursos(first.id));
  };

  return (
    <OfferBillboard courses={props.courses}>
      <Eyebrow>
        {greeting()}, @{props.username}!
      </Eyebrow>
      <div class="space-y-3">
        {/* Beside the wall on desktops: a size smaller until 2xl gives it room. */}
        <h1 class="text-4xl font-bold tracking-tight text-balance md:text-5xl 2xl:text-6xl">
          Todos os cursos em um só acesso
        </h1>
        <p class="text-sm text-muted-foreground">
          {plural(props.courses.length, 'curso', 'cursos')} ·{' '}
          {lessons() === 0
            ? 'Aulas em breve'
            : `${plural(lessons(), 'aula', 'aulas')} · ${formatDuration(duration())}`}
        </p>
      </div>
      <p class="text-base text-pretty text-foreground/85 md:text-lg">
        Desbloqueie de uma vez{' '}
        <For each={names()}>
          {(part) =>
            part.title ? <span class="font-semibold text-foreground">{part.text}</span> : part.text
          }
        </For>
        .
      </p>
      <UnlockButton class={billboardButton.primary} next={next()}>
        <Icon icon={LockOpen} />
        Desbloquear todos os cursos
      </UnlockButton>
      <OfferNote />
    </OfferBillboard>
  );
}

/**
 * The way into a course the member has no access to: a locked one opens
 * the checkout of the lifetime access, one on its way only its page.
 */
function OfferActions(props: { course: Course; next?: string }) {
  const page = () => String(paths.cursos(props.course.id));

  return (
    <Show
      when={props.course.access === 'bloqueado'}
      fallback={
        <>
          <a href={page()} class={billboardButton.primary}>
            <Icon icon={Info} />
            Conhecer o curso
          </a>
          <p class="text-sm text-muted-foreground">
            Lançamento em {formatDate(props.course.launchAt ?? props.course.updatedAt)}.
          </p>
        </>
      }
    >
      <div class="flex flex-wrap gap-3">
        <UnlockButton class={billboardButton.primary} next={props.next ?? page()}>
          <Icon icon={LockOpen} />
          Desbloquear acesso
        </UnlockButton>
        <a href={page()} class={billboardButton.secondary}>
          <Icon icon={Info} />
          Mais informações
        </a>
      </div>
      <OfferNote />
    </Show>
  );
}

/** A channel with no course published yet. */
function NoCourses() {
  return (
    <div class="flex flex-1 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-10">
      <Empty
        level={1}
        icon={<Icon icon={Layers} />}
        title="Nenhum curso por aqui ainda"
        description="Os cursos aparecem aqui assim que forem publicados."
      />
    </div>
  );
}
