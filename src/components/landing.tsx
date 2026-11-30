import { For, Show, createMemo } from 'solid-js';
import type { JSX } from '@solidjs/web';
import {
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  LogIn,
  MessagesSquare,
  MonitorSmartphone,
  Radio,
  Users,
  type IconNode,
} from 'lucide';

import { platform } from '../lib/config';
import type { Hub, HubCourse, HubMentor } from '../lib/types';
import { cn, formatDuration, initials, plural } from '../lib/utils';
import { paths } from '../router';
import { CourseCard } from './course-card';
import { CourseCover } from './course-cover';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';
import { buttonVariants } from './ui/button';
import { Icon } from './ui/icon';
import {
  CountUp,
  createPointerLight,
  createPointerParallax,
  createScrollDistance,
  reveal,
} from './motion';
import { Astronaut, Planet, Rocket, Starfield } from './space';

// The landing page: what a visitor sees at `/` before they have an account.
// It sells the hub — courses and mentoring on paid traffic — and never calls
// it a members area.
//
// It has a look of its own, apart from the platform's: outer space. Always
// dark, deep blue with ice cyan (`dark luxe`, see src/app.css), over a sky of
// stars with planets and an astronaut (./space.tsx), thin headings with a
// gradient on the words that carry them, and one light section (`paper`)
// that breaks the run of dark ones.
//
// It moves (./motion.tsx): the stars and the scenery shift with the pointer
// and the scroll, sections rise as they scroll into view, the figures count
// up, the hero's window straightens as the page scrolls and the tiles lean
// and light up under the pointer. This motion plays with the system's
// "reduce motion" setting on too, by the owner's decision.
//
// The mentor, the banner and the courses come from the CreatorChannel
// (`hub`), so what the creator changes there shows here. The rest is copy.
// No testimonials, results or prices: only what is true of the product.

const section = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
const eyebrow = 'text-xs font-medium tracking-[0.24em] text-primary uppercase';
const heading = 'text-4xl leading-[1.05] font-light tracking-tight text-balance sm:text-5xl';
/** Room for the sticky header when a menu link jumps to a section. */
const anchor = 'scroll-mt-24';

/** The words a heading leans on: lit from cyan to blue. */
function Accent(props: { children: JSX.Element }) {
  return (
    <span class="bg-linear-to-r from-[oklch(0.9_0.1_200)] to-[oklch(0.74_0.15_262)] box-decoration-clone bg-clip-text font-normal text-transparent">
      {props.children}
    </span>
  );
}

type LandingProps = {
  hub: Hub;
  /** The checkout page. Without it the main button leads to the sign-in page. */
  checkoutUrl?: string;
};

export function Landing(props: LandingProps) {
  const mentorName = () => props.hub.mentor?.name;
  const firstName = () => mentorName()?.split(' ')[0];

  return (
    <div class="dark luxe relative isolate flex min-h-svh flex-col overflow-x-clip bg-background text-foreground">
      <Starfield />
      <Header checkoutUrl={props.checkoutUrl} hasCourses={props.hub.courses.length > 0} />

      <main class="flex-1">
        <Hero hub={props.hub} checkoutUrl={props.checkoutUrl} />
        <Marquee />
        <Numbers hub={props.hub} />

        <section class={cn(section, 'py-24 sm:py-32')} aria-labelledby="pilares">
          <div ref={reveal()}>
            <p class={eyebrow}>O que é</p>
            <h2 id="pilares" class={cn(heading, 'mt-4 max-w-3xl')}>
              Um hub. Tudo o que você precisa para <Accent>escalar.</Accent>
            </h2>
          </div>
          <ul class="mt-14 grid gap-4 md:grid-cols-3">
            <Tile
              class="md:col-span-2"
              delay={0}
              icon={GraduationCap}
              title="Cursos"
              text="Trilhas organizadas, do fundamento à escala, para assistir no seu ritmo, com o seu progresso salvo aula a aula."
              glow
            />
            <Tile
              class="paper"
              delay={120}
              icon={Users}
              title="Mentorias"
              text="Encontros ao vivo para destravar campanhas, tirar dúvidas e ajustar a rota."
            />
            <Tile
              delay={0}
              icon={MessagesSquare}
              title="Canal direto"
              text={`Converse com ${firstName() ?? 'o seu mentor'} pelo chat e receba os avisos em primeira mão.`}
            />
            <Tile
              class="md:col-span-2"
              delay={120}
              icon={MonitorSmartphone}
              title="Onde você estiver"
              text="No computador ou no celular, direto do navegador. Você para em um e continua no outro."
            />
          </ul>
        </section>

        <Show when={props.hub.courses.length > 0}>
          <section id="cursos" class={cn(anchor, 'border-t')} aria-labelledby="cursos-titulo">
            <div class={cn(section, 'py-24 sm:py-32')}>
              <div
                ref={reveal()}
                class="flex flex-col gap-6 md:flex-row md:items-end md:justify-between"
              >
                <div>
                  <p class={eyebrow}>Cursos</p>
                  <h2 id="cursos-titulo" class={cn(heading, 'mt-4')}>
                    Escolha por onde <Accent>começar</Accent>
                  </h2>
                </div>
                <p class="max-w-sm text-muted-foreground">
                  Tudo o que está no hub hoje. Você assiste na ordem que fizer sentido para o seu
                  momento.
                </p>
              </div>
              <ul class="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <For each={props.hub.courses} keyed={(entry) => entry.course.id}>
                  {(entry, index) => (
                    <li ref={reveal({ delay: () => (index() % 3) * 90 })}>
                      <CourseCard
                        // The lock is about a member's plan; here every course is on offer.
                        course={{ ...entry().course, access: 'liberado' }}
                        meta={courseMeta(entry())}
                        href="#acesso"
                      />
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </section>
        </Show>

        <section id="mentorias" class={cn(anchor, 'border-t')} aria-labelledby="mentorias-titulo">
          <div class={cn(section, 'grid gap-14 py-24 sm:py-32 lg:grid-cols-[1fr_1.2fr]')}>
            <div ref={reveal()} class="lg:sticky lg:top-28 lg:self-start">
              <p class={eyebrow}>Mentorias</p>
              <h2 id="mentorias-titulo" class={cn(heading, 'mt-4')}>
                Ninguém escala <Accent>sozinho.</Accent>
              </h2>
              <p class="mt-5 max-w-md text-muted-foreground">
                Curso ensina o método. A mentoria coloca o método na sua conta de anúncios, com
                alguém olhando junto com você.
              </p>
            </div>
            <ol class="border-t">
              <Row
                number={1}
                title="Encontros ao vivo"
                text="Mentorias em grupo, com espaço para as suas perguntas."
              />
              <Row
                number={2}
                title="Agenda no hub"
                text="O próximo encontro aparece na plataforma, com um clique para pôr na sua agenda."
              />
              <Row
                number={3}
                title="Gravações disponíveis"
                text="Perdeu o horário? O encontro fica gravado junto dos cursos."
              />
            </ol>
          </div>
        </section>

        <Show when={props.hub.mentor}>
          {(mentor) => (
            <section
              id="mentor"
              class={cn(anchor, 'paper bg-background text-foreground')}
              aria-labelledby="mentor-titulo"
            >
              <div
                class={cn(
                  section,
                  'grid items-center gap-10 py-24 sm:py-32 md:grid-cols-[auto_1fr] md:gap-16',
                )}
              >
                <Portrait mentor={mentor()} />
                <div ref={reveal({ delay: 150 })} class="max-w-xl">
                  <p class={eyebrow}>Quem conduz</p>
                  <h2
                    id="mentor-titulo"
                    class="mt-4 text-5xl leading-none font-light tracking-tighter sm:text-7xl"
                  >
                    {mentor().name}
                  </h2>
                  <Show when={mentor().bio}>
                    <p class="mt-6 text-lg whitespace-pre-line text-muted-foreground">
                      {mentor().bio}
                    </p>
                  </Show>
                </div>
              </div>
            </section>
          )}
        </Show>

        <section aria-labelledby="como-funciona">
          <div class={cn(section, 'py-24 sm:py-32')}>
            <div ref={reveal()}>
              <p class={eyebrow}>Como funciona</p>
              <h2 id="como-funciona" class={cn(heading, 'mt-4')}>
                Três passos até a <Accent>primeira aula</Accent>
              </h2>
            </div>
            <ol class="mt-14 grid gap-4 md:grid-cols-3">
              <Step
                number={1}
                title="Garanta o seu acesso"
                text="A compra libera o hub inteiro para o seu e-mail."
              />
              <Step
                number={2}
                title="Entre com o seu e-mail"
                text="Use o e-mail cadastrado na compra, no computador ou no celular."
              />
              <Step
                number={3}
                title="Assista, aplique e escale"
                text="Siga as aulas, leve as dúvidas para a mentoria e volte para a conta de anúncios."
              />
            </ol>
          </div>
        </section>

        <section id="duvidas" class={cn(anchor, 'border-t')} aria-labelledby="duvidas-titulo">
          <div class={cn(section, 'grid gap-12 py-24 sm:py-32 lg:grid-cols-[1fr_1.4fr]')}>
            <div ref={reveal()}>
              <p class={eyebrow}>Dúvidas</p>
              <h2 id="duvidas-titulo" class={cn(heading, 'mt-4')}>
                Perguntas <Accent>frequentes</Accent>
              </h2>
            </div>
            <Accordion class="border-t">
              <For each={faqs}>
                {(faq) => (
                  <AccordionItem name="duvidas" class="last:border-b">
                    <AccordionTrigger class="py-6 text-lg font-normal hover:no-underline">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent class="max-w-xl pb-6 text-base text-muted-foreground">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                )}
              </For>
            </Accordion>
          </div>
        </section>

        <section id="acesso" class={cn(anchor, section, 'pb-24 sm:pb-32')} aria-labelledby="acesso-titulo">
          <div
            ref={reveal()}
            class="relative isolate overflow-hidden rounded-3xl border px-6 py-20 text-center sm:px-12 sm:py-28"
          >
            {/* A planet's horizon rising under the call. */}
            <div
              aria-hidden="true"
              class="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_80%_at_50%_120%,color-mix(in_oklab,var(--brand-to)_60%,transparent),transparent)]"
            />
            <Planet
              hue={232}
              class="absolute top-[62%] left-1/2 -z-10 w-[130%] -translate-x-1/2 opacity-80 sm:w-[90%]"
            />
            <Planet hue={200} ring class="absolute top-8 right-[6%] -z-10 w-16 sm:w-24" />
            <h2
              id="acesso-titulo"
              class="mx-auto max-w-3xl text-5xl leading-none font-light tracking-tight text-balance sm:text-7xl"
            >
              O seu próximo nível <Accent>começa aqui.</Accent>
            </h2>
            <p class="mx-auto mt-6 max-w-xl text-lg text-foreground/75">
              Cursos, mentorias e canal direto com {mentorName() ?? 'o mentor'}: tudo no{' '}
              {platform.name}.
            </p>
            <div class="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Actions checkoutUrl={props.checkoutUrl} />
            </div>
          </div>
        </section>
      </main>

      <footer class="border-t">
        <div class={cn(section, 'flex flex-col gap-5 py-12 text-sm text-muted-foreground')}>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Wordmark />
            <a
              href={`mailto:${platform.supportEmail}`}
              class="underline-offset-4 hover:text-foreground hover:underline"
            >
              {platform.supportEmail}
            </a>
          </div>
          <p class="max-w-3xl text-xs">
            Os resultados variam de pessoa para pessoa e dependem de dedicação, experiência e
            investimento em anúncios. Nada nesta página é promessa ou garantia de ganhos.
          </p>
        </div>
      </footer>
    </div>
  );
}

const courseMeta = (entry: HubCourse) =>
  entry.lessonCount > 0
    ? `${plural(entry.lessonCount, 'aula', 'aulas')} · ${formatDuration(entry.durationSec)}`
    : 'Em breve';

const faqs = [
  {
    question: `Para quem é o ${platform.name}?`,
    answer:
      'Para quem quer aprender tráfego pago desde a primeira campanha e para quem já anuncia e quer escalar com método e acompanhamento.',
  },
  {
    question: 'Como eu acesso depois da compra?',
    answer:
      'Com o e-mail cadastrado na compra: clique em Entrar e use a sua senha. Se precisar, você redefine a senha na própria tela de entrada.',
  },
  {
    question: 'Posso assistir pelo celular?',
    answer:
      'Sim. O hub abre no navegador do celular, do tablet e do computador, e o seu progresso acompanha você.',
  },
  {
    question: 'E se eu perder uma mentoria ao vivo?',
    answer: 'A gravação fica disponível no hub, junto dos cursos.',
  },
  {
    question: 'Como falo com o suporte?',
    answer: `Escreva para ${platform.supportEmail}.`,
  },
];

/** The name in wide capitals, behind the brand's rocket. */
function Wordmark() {
  return (
    <span class="flex items-center gap-3 text-sm font-semibold tracking-[0.28em] text-foreground uppercase">
      <Rocket class="w-8" />
      {platform.name}
    </span>
  );
}

/** The main button: a lit pill with a glow under it. */
const pill = (size: 'sm' | 'lg') =>
  cn(
    buttonVariants({ size }),
    'rounded-full font-semibold tracking-[0.14em] uppercase shadow-[0_8px_40px_-10px_var(--primary)] ring-1 ring-white/25 ring-inset hover:scale-[1.03] active:scale-[0.98]',
    size === 'lg' ? 'glow h-13 px-8 text-sm max-sm:w-full' : 'h-9 px-4 text-xs',
  );

function Header(props: { checkoutUrl?: string; hasCourses: boolean }) {
  const link =
    'rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50';
  return (
    <header class="sticky top-0 z-40 border-b bg-background/70 backdrop-blur-md">
      <div class={cn(section, 'flex h-16 items-center justify-between gap-4')}>
        <Wordmark />
        <nav
          aria-label="Seções da página"
          class="hidden items-center gap-8 text-sm text-muted-foreground md:flex"
        >
          <Show when={props.hasCourses}>
            <a href="#cursos" class={link}>
              Cursos
            </a>
          </Show>
          <a href="#mentorias" class={link}>
            Mentorias
          </a>
          <a href="#duvidas" class={link}>
            Dúvidas
          </a>
        </nav>
        <div class="flex items-center gap-4">
          <Show
            when={props.checkoutUrl}
            fallback={
              <a href={String(paths.entrar())} class={pill('sm')}>
                Entrar
              </a>
            }
          >
            {(url) => (
              <>
                <a
                  href={String(paths.entrar())}
                  class={cn(link, 'flex items-center gap-2 text-sm text-muted-foreground')}
                >
                  <Icon icon={LogIn} class="size-4" />
                  Entrar
                </a>
                <a href={url()} class={cn(pill('sm'), 'max-sm:hidden')}>
                  Quero entrar
                </a>
              </>
            )}
          </Show>
        </div>
      </div>
    </header>
  );
}

/**
 * The page's two actions. With a checkout: buy (main) and sign in. Without
 * one, signing in is the main action.
 */
function Actions(props: { checkoutUrl?: string }) {
  const second =
    'flex h-13 items-center gap-2 rounded-full px-4 text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50';
  return (
    <Show
      when={props.checkoutUrl}
      fallback={
        <a href={String(paths.entrar())} class={pill('lg')}>
          Entrar no hub
          <Icon icon={ArrowRight} />
        </a>
      }
    >
      {(url) => (
        <>
          <a href={url()} class={pill('lg')}>
            Quero fazer parte
            <Icon icon={ArrowUpRight} />
          </a>
          <a href={String(paths.entrar())} class={second}>
            Já sou aluno
            <Icon icon={ArrowRight} class="size-4" />
          </a>
        </>
      )}
    </Show>
  );
}

/** The opening lines arrive one after the other when the page loads (CSS, so before any script). */
const enter = 'animate-in fade-in slide-in-from-bottom-6 fill-mode-both duration-1000 ease-out';

const HEADLINE = 'Escale as suas campanhas. Construa o seu'.split(' ');

function Hero(props: LandingProps) {
  // The scenery shifts against the pointer, near things more than far ones.
  const pointer = createPointerParallax();
  const shift = (depth: number) => ({
    translate: `${-pointer().x * depth}px ${-pointer().y * depth}px`,
  });

  return (
    <section class="relative isolate" aria-labelledby="titulo">
      {/* A nebula's light falling from the top of the page. */}
      <div
        aria-hidden="true"
        class="absolute inset-x-0 top-0 -z-10 h-[52rem] bg-[radial-gradient(ellipse_55%_60%_at_50%_0%,color-mix(in_oklab,var(--brand-to)_48%,transparent),transparent),radial-gradient(ellipse_30%_35%_at_82%_30%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent)]"
      />
      <div aria-hidden="true" class="absolute inset-0 -z-10">
        <div
          class="absolute top-16 -left-36 w-56 sm:top-36 sm:-left-28 sm:w-96 lg:top-52 lg:-left-20"
          style={shift(18)}
        >
          <Planet hue={228} ring moon class="w-full max-lg:opacity-45" />
        </div>
        <div class="absolute top-24 right-[7%] w-14 sm:w-20 xl:right-[19%]" style={shift(8)}>
          <Planet hue={195} class="w-full" />
        </div>
        <div class="absolute top-40 right-[3%] hidden w-44 xl:block 2xl:right-[8%]" style={shift(34)}>
          <Astronaut class="drift w-full" />
        </div>
      </div>

      <div class={cn(section, 'pt-14 text-center sm:pt-28')}>
        {/* On small screens the astronaut floats above the opening lines. */}
        <Astronaut class="drift mx-auto mb-8 w-24 xl:hidden" />
        <p
          class={cn(
            enter,
            'mx-auto flex w-fit items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[0.6875rem] font-medium tracking-[0.12em] uppercase sm:text-xs sm:tracking-[0.18em]',
          )}
        >
          <span class="relative flex size-1.5">
            <span class="absolute inline-flex size-full animate-ping rounded-full bg-primary" />
            <span class="relative size-1.5 rounded-full bg-primary" />
          </span>
          Cursos e mentorias de tráfego pago
        </p>
        <h1
          id="titulo"
          class="mx-auto mt-8 max-w-4xl text-5xl leading-none font-light tracking-tighter text-balance sm:text-7xl lg:text-[5.5rem]"
        >
          {/* Word by word; the spaces stay text, so the heading reads as one sentence. */}
          <For each={HEADLINE}>
            {(word, index) => (
              <>
                <span
                  class={cn(enter, 'inline-block blur-in-sm')}
                  style={{ 'animation-delay': `${150 + index() * 70}ms` }}
                >
                  {word}
                </span>{' '}
              </>
            )}
          </For>
          <span
            class={cn(enter, 'inline-block blur-in-sm')}
            style={{ 'animation-delay': `${150 + HEADLINE.length * 70 + 120}ms` }}
          >
            <Accent>legado.</Accent>
          </span>
        </h1>
        <p
          class={cn(enter, 'mx-auto mt-7 max-w-xl text-lg text-pretty text-foreground/75')}
          style={{ 'animation-delay': '800ms' }}
        >
          O {platform.name} reúne em um só lugar os cursos, as mentorias e o acompanhamento para
          você dominar o tráfego pago, do primeiro anúncio à escala.
        </p>
        <div
          class={cn(enter, 'mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row')}
          style={{ 'animation-delay': '950ms' }}
        >
          <Actions checkoutUrl={props.checkoutUrl} />
        </div>

        <Show
          when={props.hub.courses.length > 0}
          fallback={<div class="h-20 sm:h-28" />}
        >
          <Preview courses={props.hub.courses} mentor={props.hub.mentor?.name.split(' ')[0]} />
        </Show>
      </div>
    </section>
  );
}

/**
 * A look inside the hub, drawn with the channel's own courses: a window with
 * the first course up front and the next ones beside it. Decorative.
 */
function Preview(props: { courses: HubCourse[]; mentor?: string }) {
  const featured = () => props.courses[0]!.course;
  const others = () => props.courses.slice(1, 5);
  let frame: HTMLDivElement | undefined;
  // Leaning back while it is low on the screen; upright once scrolled up.
  const distance = createScrollDistance(() => frame);
  const chip =
    'float absolute hidden items-center gap-2.5 rounded-full border border-white/15 bg-card/90 py-2 pr-4 pl-2 text-sm font-medium shadow-2xl backdrop-blur-md lg:flex';

  return (
    <div
      ref={frame}
      aria-hidden="true"
      class={cn(enter, 'relative mx-auto mt-16 max-w-5xl text-left sm:mt-20')}
      style={{ 'animation-delay': '1100ms' }}
    >
      <div
        class="origin-top overflow-hidden rounded-t-2xl border border-b-0 border-white/15 bg-card shadow-[0_-20px_120px_-40px_var(--primary)] will-change-transform"
        style={{
          transform: `perspective(1600px) rotateX(${distance() * 22}deg) scale(${1 - distance() * 0.06})`,
        }}
      >
        <div class="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
          <span class="size-2.5 rounded-full bg-white/20" />
          <span class="size-2.5 rounded-full bg-white/20" />
          <span class="size-2.5 rounded-full bg-white/20" />
          <span class="ml-3 text-xs text-muted-foreground">{platform.name}</span>
        </div>
        <div
          class={cn(
            'grid gap-4 p-4 sm:p-6',
            others().length > 0 && 'md:grid-cols-[1.5fr_1fr]',
          )}
        >
          <div class="relative overflow-hidden rounded-xl">
            <CourseCover course={featured()} compact class="aspect-video" />
            <div class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/50 to-transparent p-5 pt-16">
              <p class="text-[0.6875rem] font-medium tracking-[0.2em] text-white/75 uppercase">
                Em destaque
              </p>
              <p class="mt-1 text-xl font-medium text-white sm:text-2xl">{featured().title}</p>
            </div>
          </div>
          <Show when={others().length > 0}>
            <div class="grid grid-cols-2 content-start gap-3 max-md:hidden">
              <For each={others()}>
                {(entry) => (
                  <div>
                    <CourseCover
                      course={entry.course}
                      compact
                      class="aspect-video rounded-lg [&>svg]:size-8"
                    />
                    <p class="mt-2 truncate text-xs text-muted-foreground">{entry.course.title}</p>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
      {/* The window sinks into the page instead of ending on an edge. */}
      <div class="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-background to-transparent" />

      <p class={cn(chip, 'top-[30%] -left-14')}>
        <span class="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Icon icon={Radio} class="size-4" />
        </span>
        Mentorias ao vivo
      </p>
      <p class={cn(chip, '-right-12 bottom-[32%] [animation-delay:-2s]')}>
        <span class="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Icon icon={MessagesSquare} class="size-4" />
        </span>
        Chat com {props.mentor ?? 'o mentor'}
      </p>
    </div>
  );
}

const MARQUEE = ['Cursos', 'Mentorias', 'Tráfego pago', 'Escala', 'Legado'];

/** A slow band of the page's words, between the opening and the numbers. Decorative. */
function Marquee() {
  const run = () => (
    <div class="flex shrink-0 items-center">
      <For each={[...MARQUEE, ...MARQUEE]}>
        {(word) => (
          <>
            <span class="px-8 text-3xl font-light tracking-[0.2em] text-foreground/90 uppercase sm:text-4xl">
              {word}
            </span>
            <span class="text-xl text-primary">✦</span>
          </>
        )}
      </For>
    </div>
  );
  return (
    <div aria-hidden="true" class="overflow-hidden border-y py-7">
      <div class="marquee flex w-max">
        {run()}
        {run()}
      </div>
    </div>
  );
}

/**
 * What is in the hub today, in large figures over the channel's banner (the
 * creator's own picture). Without a banner the figures stand on the page;
 * without courses there is nothing to count and the section is left out.
 */
function Numbers(props: { hub: Hub }) {
  const totals = createMemo(() => {
    const courses = props.hub.courses;
    return {
      courses: courses.length,
      lessons: courses.reduce((total, entry) => total + entry.lessonCount, 0),
      seconds: courses.reduce((total, entry) => total + entry.durationSec, 0),
    };
  });

  return (
    <Show when={totals().lessons > 0}>
      <section class="relative isolate overflow-hidden" aria-labelledby="numeros">
        <Show when={props.hub.bannerUrl}>
          {(src) => (
            <div aria-hidden="true" class="absolute inset-0 -z-10">
              <img src={src()} alt="" loading="lazy" class="size-full object-cover" />
              <div class="absolute inset-0 bg-linear-to-r from-background via-background/80 to-background/30" />
              <div class="absolute inset-0 bg-linear-to-b from-background via-transparent to-background" />
            </div>
          )}
        </Show>
        <div class={cn(section, 'py-24 sm:py-32')}>
          <div ref={reveal()}>
            <p class={eyebrow}>O hub hoje</p>
            <h2 id="numeros" class={cn(heading, 'mt-4 max-w-xl')}>
              Conteúdo para sair do zero e ir <Accent>além.</Accent>
            </h2>
          </div>
          <dl class="mt-14 flex flex-wrap gap-x-16 gap-y-10">
            <Stat value={totals().courses} label={totals().courses === 1 ? 'curso' : 'cursos'} />
            <Stat value={totals().lessons} label={totals().lessons === 1 ? 'aula' : 'aulas'} />
            <Stat value={totals().seconds} format={formatDuration} label="de conteúdo" />
          </dl>
        </div>
      </section>
    </Show>
  );
}

function Stat(props: { value: number; label: string; format?: (value: number) => string }) {
  return (
    <div ref={reveal()} class="flex flex-col-reverse gap-2">
      <dt class="text-sm tracking-[0.18em] text-foreground/75 uppercase">{props.label}</dt>
      <dd class="text-6xl leading-none font-extralight tracking-tighter tabular-nums sm:text-8xl">
        <CountUp value={props.value} format={props.format} />
      </dd>
    </div>
  );
}

/** One tile of the "what it is" grid. `paper` in `class` makes it the cream one. */
function Tile(props: {
  icon: IconNode;
  title: string;
  text: string;
  class?: string;
  glow?: boolean;
  /** Milliseconds after its row starts to appear. */
  delay?: number;
}) {
  const light = createPointerLight();
  return (
    // `paper` in `class` makes this the light tile: its colors reach the card inside.
    <li ref={reveal({ delay: () => props.delay })} class={cn('rounded-2xl', props.class)}>
      <div
        onPointerMove={light.onPointerMove}
        onPointerLeave={light.onPointerLeave}
        style={light.style()}
        class="group/tile relative isolate flex h-full min-h-56 flex-col justify-between gap-10 overflow-hidden rounded-2xl border bg-card/80 p-7 text-card-foreground backdrop-blur-sm [.paper_&]:bg-card transition-transform duration-300 ease-out will-change-transform sm:p-8"
      >
        {/* A light under the pointer. */}
        <div
          aria-hidden="true"
          class="absolute inset-0 -z-10 bg-[radial-gradient(22rem_circle_at_var(--pointer-x)_var(--pointer-y),color-mix(in_oklab,var(--primary)_22%,transparent),transparent)] opacity-0 transition-opacity duration-500 group-hover/tile:opacity-100"
        />
        <Show when={props.glow}>
          <div
            aria-hidden="true"
            class="absolute -top-24 -right-24 -z-10 size-72 rounded-full bg-primary/25 blur-3xl"
          />
        </Show>
        <Icon icon={props.icon} class="size-7 text-primary" strokeWidth={1.25} />
        <div>
          <h3 class="text-2xl font-light tracking-tight">{props.title}</h3>
          <p class="mt-2 max-w-md text-sm/relaxed text-muted-foreground">{props.text}</p>
        </div>
      </div>
    </li>
  );
}

function Row(props: { number: number; title: string; text: string }) {
  return (
    <li ref={reveal({ delay: () => (props.number - 1) * 110 })} class="flex gap-6 border-b py-8">
      <span
        aria-hidden="true"
        class="flex h-8 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium text-primary tabular-nums"
      >
        {String(props.number).padStart(2, '0')}
      </span>
      <div>
        <h3 class="text-2xl font-light tracking-tight">{props.title}</h3>
        <p class="mt-2 text-muted-foreground">{props.text}</p>
      </div>
    </li>
  );
}

function Step(props: { number: number; title: string; text: string }) {
  return (
    <li
      ref={reveal({ delay: () => (props.number - 1) * 110 })}
      class="rounded-2xl border bg-card/60 p-7 backdrop-blur-sm transition-colors duration-500 hover:border-primary/60 sm:p-8"
    >
      <span
        aria-hidden="true"
        class="text-6xl leading-none font-extralight tracking-tighter text-primary tabular-nums"
      >
        {String(props.number).padStart(2, '0')}
      </span>
      <h3 class="mt-8 text-xl font-medium tracking-tight">{props.title}</h3>
      <p class="mt-2 text-sm/relaxed text-muted-foreground">{props.text}</p>
    </li>
  );
}

/** The mentor's picture as a portrait; their initials while the channel has no photo. */
function Portrait(props: { mentor: HubMentor }) {
  return (
    <div ref={reveal()} class="aspect-4/5 w-56 overflow-hidden rounded-3xl bg-foreground sm:w-72">
      <Show
        when={props.mentor.photoUrl}
        fallback={
          <span
            aria-hidden="true"
            class="flex size-full items-center justify-center text-7xl font-extralight tracking-tighter text-background"
          >
            {initials(props.mentor.name)}
          </span>
        }
      >
        {(src) => (
          <img src={src()} alt={props.mentor.name} loading="lazy" class="size-full object-cover" />
        )}
      </Show>
    </div>
  );
}
