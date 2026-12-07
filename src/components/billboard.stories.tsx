import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { LockOpen } from 'lucide';
import { expect } from 'storybook/test';

import banner from '../assets/demo-trail-banner.svg';
import { courses } from '../lib/mock-data';
import type { Course } from '../lib/types';
import { plural } from '../lib/utils';
import { Eyebrow, OfferBillboard, billboardButton } from './billboard';
import { Icon } from './ui/icon';

// The billboard of the lifetime access, which Início shows a member with no
// course yet while more than one is locked: every course the payment opens,
// as a wall of their covers beside the copy. The copy here stands in for
// Início's (src/routes/(membros)/inicio.tsx), which also opens the checkout.

const locked = (list: Course[]) =>
  list.map((course) => ({ ...course, access: 'bloqueado' as const }));

/** As the API sends them: trails, each with its banner (its title drawn in). */
const trails = locked(courses.slice(0, 3)).map((course) => ({ ...course, coverUrl: banner }));

const meta = {
  component: OfferBillboard,
  parameters: { layout: 'fullscreen' },
  args: { courses: trails },
  render: (args) => (
    <OfferBillboard {...args}>
      <Eyebrow>Boa noite, @ana.souza!</Eyebrow>
      <div class="space-y-3">
        <h1 class="text-4xl font-bold tracking-tight text-balance md:text-5xl 2xl:text-6xl">
          Todos os cursos em um só acesso
        </h1>
        <p class="text-sm text-muted-foreground">
          {plural(args.courses.length, 'curso', 'cursos')}
        </p>
      </div>
      <p class="text-base text-pretty text-foreground/85 md:text-lg">
        Desbloqueie de uma vez todos eles, com um único pagamento.
      </p>
      <button type="button" class={billboardButton.primary}>
        <Icon icon={LockOpen} />
        Desbloquear todos os cursos
      </button>
    </OfferBillboard>
  ),
} satisfies Meta<typeof OfferBillboard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The covers are art: the copy beside them is what is read out. */
export const TrilhasComBanner: Story = {
  name: 'Trilhas com banner',
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { level: 1, name: 'Todos os cursos em um só acesso' }),
    ).toBeVisible();
    await expect(canvas.queryAllByRole('img')).toHaveLength(0);
  },
};

export const DoisCursos: Story = {
  name: 'Dois cursos',
  args: { courses: trails.slice(0, 2) },
};

/** Courses with no banner get the generated art, its icon alone; past six, the copy counts the rest. */
export const CapasGeradas: Story = {
  name: 'Capas geradas, oito cursos',
  args: { courses: locked(courses.slice(0, 8)) },
};

export const Celular: Story = {
  name: 'Celular',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};
