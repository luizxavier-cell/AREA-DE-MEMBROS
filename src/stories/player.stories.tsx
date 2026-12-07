import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { seedCourses } from '../server/example-backend';
import { Screen } from './screen';

// The lesson player in each of its states, rendered by the real app.
const meta = {
  title: 'Telas/Player de aula',
  component: Screen,
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: { url: { control: 'text' } },
} satisfies Meta<typeof Screen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AulaEmVideo: Story = {
  name: 'Aula em vídeo',
  args: { url: '/cursos/metodo-criador/aulas/reaproveitar' },
};

export const AulaComMateriais: Story = {
  name: 'Aula em texto com materiais',
  args: { url: '/cursos/kit-de-templates/aulas/midia-kit' },
};

export const GravacaoAoVivo: Story = {
  name: 'Gravação de mentoria ao vivo',
  args: { url: '/cursos/mentorias-ao-vivo/aulas/mentoria-10' },
};

export const ModuloNaoLiberado: Story = {
  name: 'Módulo ainda não liberado',
  args: { url: '/cursos/metodo-criador/aulas/precificacao' },
};

// A locked course's lesson with no preview (the creator set no free seconds,
// so the API signs no URL): no player, only the way in.
export const CursoBloqueado: Story = {
  name: 'Curso bloqueado',
  args: { url: '/cursos/masterclass-negocio-digital/aulas/funil' },
  beforeEach: () => seedCourses(),
  play: async ({ canvas, canvasElement }) => {
    await expect(await canvas.findByRole('heading', { name: 'Aula bloqueada' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Desbloquear acesso' })).toBeVisible();
    await expect(canvas.queryByText(/Prévia gratuita/)).toBeNull();
    await expect(canvasElement.querySelector('hlsjs-video')).toBeNull();
  },
};

// A locked course's lesson that has a preview: the player plays the free
// seconds, and the button that marks a lesson done offers the way in.
export const CursoBloqueadoComPrevia: Story = {
  name: 'Curso bloqueado — prévia gratuita',
  args: { url: '/cursos/masterclass-negocio-digital/aulas/modelo-de-negocio' },
  beforeEach: () => seedCourses(),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('heading', { level: 1, name: 'Modelo de negócio do criador' }),
    ).toBeVisible();
    await expect(canvas.getByText(/Prévia gratuita/)).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Desbloquear acesso' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Marcar como concluída' })).toBeNull();
  },
};

export const AulaNaoEncontrada: Story = {
  name: 'Aula não encontrada',
  args: { url: '/cursos/metodo-criador/aulas/aula-que-nao-existe' },
};

export const PlayerCelular: Story = {
  name: 'Aula em vídeo — celular',
  args: { url: '/cursos/metodo-criador/aulas/reaproveitar' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};
