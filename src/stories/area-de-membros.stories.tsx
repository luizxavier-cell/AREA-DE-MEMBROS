import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, waitFor } from 'storybook/test';

import { seedCreatorPhoto, seedProgress } from '../server/example-backend';
import { platform } from '../lib/config';
import { Screen } from './screen';

// Full screens of the members area, rendered by the real app at each URL.
// Links work inside the story (in-memory router); data comes from
// src/lib/mock-data.ts through src/lib/api.ts, with the BFF's server module
// swapped for src/server/example-backend.ts (see .storybook/vite.config.ts).
const meta = {
  title: 'Telas/Área de membros',
  id: 'telas-area-de-membros',
  component: Screen,
  // One router per story: keep these out of the multi-story Docs page.
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: { url: { control: 'text' } },
} satisfies Meta<typeof Screen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Inicio: Story = { name: 'Início', args: { url: '/inicio' } };

// A member who hasn't opened any lesson yet: no "Continuar assistindo", and the
// billboard invites them to start. Restores the seed progress on the way out.
export const InicioAlunoNovo: Story = {
  name: 'Início — aluno novo',
  args: { url: '/inicio' },
  beforeEach: () => {
    seedProgress({ completed: [], lastLesson: {} });
    return () => seedProgress();
  },
};

export const MeusCursos: Story = { name: 'Meus cursos', args: { url: '/cursos' } };

export const BuscaSemResultado: Story = {
  name: 'Meus cursos — busca sem resultado',
  args: { url: '/cursos?busca=astronomia' },
};

export const CursoEmAndamento: Story = {
  name: 'Curso — em andamento',
  args: { url: '/cursos/metodo-criador' },
};

export const CursoConcluido: Story = {
  name: 'Curso — concluído',
  args: { url: '/cursos/bio-que-converte' },
};

export const CursoBloqueado: Story = {
  name: 'Curso — fora do plano',
  args: { url: '/cursos/masterclass-negocio-digital' },
};

export const CursoEmBreve: Story = {
  name: 'Curso — em breve',
  args: { url: '/cursos/fotografia-mobile' },
};

export const CursoNaoEncontrado: Story = {
  name: 'Curso — não encontrado',
  args: { url: '/cursos/curso-que-nao-existe' },
};

export const MinhaConta: Story = { name: 'Minha conta', args: { url: '/conta' } };

// The creator's photo is the CreatorChannel's profile photo.
export const Chat: Story = {
  name: 'Chat',
  args: { url: '/chat' },
  play: async ({ canvas }) => {
    const photo = await canvas.findByRole('img', { name: platform.creator.name });
    await waitFor(() => expect((photo as HTMLImageElement).naturalWidth).toBeGreaterThan(0));
  },
};

// A channel with no profile photo: the avatar shows the creator's initials.
export const ChatSemFoto: Story = {
  name: 'Chat — criador sem foto',
  args: { url: '/chat' },
  beforeEach: () => {
    seedCreatorPhoto(null);
    return () => seedCreatorPhoto();
  },
  play: async ({ canvas }) => {
    await canvas.findByRole('heading', { name: platform.creator.name });
    await expect(canvas.queryByRole('img', { name: platform.creator.name })).toBeNull();
  },
};

export const Ajuda: Story = { name: 'Ajuda', args: { url: '/ajuda' } };

export const InicioCelular: Story = {
  name: 'Início — celular',
  args: { url: '/inicio' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

// The open search needs the bar's room: the platform name steps aside while
// the field holds text, but the home link keeps it as its accessible name.
export const InicioCelularBuscando: Story = {
  name: 'Início — celular, buscando',
  args: { url: '/inicio' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  play: async ({ canvas, userEvent }) => {
    const brand = await canvas.findByText(platform.name, { selector: 'header a span' });
    await expect(brand).toBeVisible();
    await expect(brand.scrollWidth).toBeLessThanOrEqual(brand.clientWidth);

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Buscar cursos' }), 'bio');
    await userEvent.tab();

    await waitFor(() => expect(brand.getBoundingClientRect().width).toBeLessThanOrEqual(1));
    await expect(canvas.getByRole('link', { name: platform.name })).toContainElement(brand);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
