import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { For, Show, createMemo } from 'solid-js';
import { Info, Layers, Play, RotateCcw, ShoppingBag } from 'lucide';

import { Billboard, BillboardProgress, Eyebrow, billboardButton } from '../../components/billboard';
import { CourseCard } from '../../components/course-card';
import { Rail } from '../../components/rail';
import { Icon } from '../../components/ui/icon';
import { Empty } from '../../components/ui/misc';
import { getCourses, getMember, getProgress } from '../../lib/api';
import { platform } from '../../lib/config';
import { courseStats, type CourseStats, type CourseStatus } from '../../lib/progress';
import type { Course } from '../../lib/types';
import { formatDate, formatDuration, plural } from '../../lib/utils';
import { paths } from '../../router';

export const route = {
  preload: () => {
    void getMember();
    void getCourses();
    void getProgress();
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

  // The billboard: the course studied last, else one in progress, else the
  // first not started, else the first of the plan. With nothing in the plan
  // yet, a course the member can buy, else one outside the plan, else one on
  // its way.
  const featured = createMemo((): Entry | undefined => {
    const list = enrolled();
    if (list.length === 0) {
      const outside = storefront().filter((course) => course.access === 'bloqueado');
      const offer = outside.find((course) => course.offerUrl) ?? outside[0] ?? storefront()[0];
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

      <Show when={featured()} fallback={<NoCourses />}>
        {(entry) => <HomeBillboard entry={entry()} firstName={member().name.split(' ')[0]!} />}
      </Show>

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

function HomeBillboard(props: { entry: Entry; firstName: string }) {
  const course = () => props.entry.course;
  const stats = () => props.entry.stats;
  const lessonCount = () => course().modules.reduce((n, module) => n + module.lessons.length, 0);
  const inPlan = () => course().access === 'liberado';
  const greeting = () => {
    if (course().access === 'em-breve') return 'Em breve';
    if (!inPlan()) return 'Em destaque';
    return stats().status === 'em-andamento' ? 'Continue de onde parou' : 'Bons estudos';
  };

  return (
    <Billboard course={course()}>
      <Eyebrow>
        Olá, {props.firstName}! {greeting()}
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
      <Show when={inPlan()} fallback={<OfferActions course={course()} />}>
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

/** The way into a course outside the plan: its offer when it has one, and its page. */
function OfferActions(props: { course: Course }) {
  const page = () => String(paths.cursos(props.course.id));

  return (
    <>
      <div class="flex flex-wrap gap-3">
        <Show
          when={props.course.access === 'bloqueado' && props.course.offerUrl}
          fallback={
            <a href={page()} class={billboardButton.primary}>
              <Icon icon={Info} />
              Conhecer o curso
            </a>
          }
        >
          {(offer) => (
            <>
              <a href={offer()} class={billboardButton.primary}>
                <Icon icon={ShoppingBag} />
                Quero ter acesso
              </a>
              <a href={page()} class={billboardButton.secondary}>
                <Icon icon={Info} />
                Mais informações
              </a>
            </>
          )}
        </Show>
      </div>
      <p class="text-sm text-muted-foreground">
        {props.course.access === 'em-breve'
          ? `Lançamento em ${formatDate(props.course.launchAt ?? props.course.updatedAt)}.`
          : 'Este curso não faz parte do seu plano.'}
      </p>
    </>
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
