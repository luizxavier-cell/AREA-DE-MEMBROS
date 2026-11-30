import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, waitFor } from 'storybook/test';

import banner from '../assets/auth-panel.jpg?w=1600&format=jpg&as=picture';
import photo from '../assets/auth-panel.jpg?w=320&h=320&fit=cover&format=jpg&as=picture';
import { platform } from '../lib/config';
import { courses, mentorBio } from '../lib/mock-data';
import type { Hub } from '../lib/types';
import { Landing } from './landing';

// The landing page fed with the example data: the same shape the BFF reads
// from the CreatorChannel (its brand and its trails).

const hub: Hub = {
  mentor: { name: platform.creator.name, bio: mentorBio, photoUrl: photo.img.src },
  bannerUrl: banner.img.src,
  courses: courses.map((course) => {
    const lessons = course.modules.flatMap((module) => module.lessons);
    return {
      course,
      lessonCount: lessons.length,
      durationSec: lessons.reduce((total, lesson) => total + lesson.durationSec, 0),
    };
  }),
};

/** Scrolls to what is still below the fold and waits for it to rise into view. */
async function revealed(element: HTMLElement) {
  element.scrollIntoView({ block: 'center' });
  await waitFor(() => expect(element).toBeVisible());
}

const CHECKOUT = 'https://checkout.exemplo.com/scale-legacy';

const meta = {
  component: Landing,
  // A whole page: keep it out of the multi-story Docs page.
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { hub, checkoutUrl: CHECKOUT },
} satisfies Meta<typeof Landing>;

export default meta;
type Story = StoryObj<typeof meta>;

/** With a checkout page: buying is the main action, signing in the second. */
export const Default: Story = {
  name: 'Com checkout',
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Escale as suas campanhas. Construa o seu legado.',
    );
    for (const link of canvas.getAllByRole('link', { name: 'Quero fazer parte' })) {
      await expect(link).toHaveAttribute('href', CHECKOUT);
    }
    await expect(canvas.getAllByRole('link', { name: 'Já sou aluno' })[0]).toHaveAttribute(
      'href',
      '/entrar',
    );
    // Below the fold the sections wait hidden and rise when scrolled to.
    const photo = canvas.getByRole('img', { name: platform.creator.name });
    await expect(photo.closest('[data-reveal]')).toHaveAttribute('data-reveal', 'waiting');
    await revealed(photo);
    await expect(photo.closest('[data-reveal]')).toHaveAttribute('data-reveal', 'shown');
    await expect(document.body).not.toHaveTextContent(/área de membros/i);
  },
};

/** No checkout page set (VITE_CHECKOUT_URL): the main action is signing in. */
export const SemCheckout: Story = {
  name: 'Sem checkout',
  args: { checkoutUrl: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('link', { name: 'Quero fazer parte' })).toBeNull();
    for (const link of canvas.getAllByRole('link', { name: 'Entrar no hub' })) {
      await expect(link).toHaveAttribute('href', '/entrar');
    }
  },
};

/** The channel has no banner and no profile photo: generated backdrop, initials. */
export const SemImagens: Story = {
  name: 'Canal sem banner nem foto',
  args: {
    hub: { ...hub, bannerUrl: undefined, mentor: { ...hub.mentor!, photoUrl: undefined } },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('img', { name: platform.creator.name })).toBeNull();
    await revealed(canvas.getByRole('heading', { name: platform.creator.name }));
  },
};

/** The API could not be read: no mentor, no courses, and the page still sells. */
export const SemDadosDoCanal: Story = {
  name: 'Sem dados do canal',
  args: { hub: { mentor: null, courses: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('heading', { name: 'Escolha por onde começar' })).toBeNull();
    await expect(canvas.queryByRole('link', { name: 'Cursos' })).toBeNull();
    await revealed(canvas.getByRole('heading', { name: 'Ninguém escala sozinho.' }));
  },
};

export const Celular: Story = {
  name: 'Celular',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};
