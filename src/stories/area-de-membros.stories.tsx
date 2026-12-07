import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, waitFor, within } from 'storybook/test';

import banner from '../assets/demo-trail-banner.svg';
import { PIX_CHECK_EVERY_MS, holdPix } from '../components/unlock';
import {
  seedCourses,
  seedCreatorPhoto,
  seedMember,
  seedNotices,
  seedNotifications,
  seedPix,
  seedProgress,
} from '../server/example-backend';
import { platform } from '../lib/config';
import { courses, exampleVideoUrl, member, mockAuth, notices } from '../lib/mock-data';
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
  // Opening the Avisos page or the bell marks things read, and the account
  // stories confirm or change the e-mail: every story starts from the seed.
  beforeEach: () => {
    seedMember();
    seedNotices();
    seedNotifications();
  },
} satisfies Meta<typeof Screen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The example backend answers a code after a pause, like the API. */
const WAIT = { timeout: 5000 };

/**
 * The one copy of a text on screen: the bell's panel is in the page twice
 * (the phone's bar and the desktop sidebar), only the open one shows.
 */
async function shown(canvas: ReturnType<typeof within>, text: string) {
  return waitFor(() => {
    const match = canvas
      .getAllByText(text)
      .find((element: HTMLElement) => element.checkVisibility());
    if (!match) throw new Error(`"${text}" is not on screen`);
    return match;
  });
}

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

// Trails published before their videos, each with its banner (16:9, its
// title drawn in): all of them side by side in the "Meus cursos" row, and the
// featured one's banner whole above the copy, never under it.
const trailsWithBanners = () =>
  courses
    .filter((course) => course.access === 'liberado')
    .map((course) => ({
      ...course,
      coverUrl: banner,
      modules: [{ id: 'aulas', title: 'Aulas', lessons: [] }],
    }));

const seedTrailsWithBanners = () => {
  seedCourses(trailsWithBanners());
  seedProgress({ completed: [], lastLesson: {} });
  return () => {
    seedCourses();
    seedProgress();
  };
};

export const InicioTrilhasSemAulas: Story = {
  name: 'Início — trilhas com banner, sem aulas',
  args: { url: '/inicio' },
  beforeEach: seedTrailsWithBanners,
  play: async ({ canvas }) => {
    const row = await canvas.findByRole('region', { name: /Meus cursos/ });
    await expect(within(row).getAllByText('Aulas em breve')).toHaveLength(
      trailsWithBanners().length,
    );
  },
};

export const InicioTrilhasSemAulasCelular: Story = {
  name: 'Início — trilhas com banner, celular',
  args: { url: '/inicio' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  beforeEach: seedTrailsWithBanners,
};

// A member with no course released yet: every course is locked (or on its
// way). One payment unlocks them all, so the billboard offers them together,
// never one of them: every name, and a wall of their covers. The storefront,
// alone on the page, is a grid as wide as it.
const outsidePlan = () =>
  courses.map((course) =>
    course.access === 'liberado' ? { ...course, access: 'bloqueado' as const } : course,
  );

const seedOutsidePlan = (next = outsidePlan()) => {
  seedCourses(next);
  seedProgress({ completed: [], lastLesson: {} });
  return () => {
    seedCourses();
    seedProgress();
  };
};

const OFFER = 'Todos os cursos em um só acesso';

export const InicioNadaLiberado: Story = {
  name: 'Início — nenhum curso liberado',
  args: { url: '/inicio' },
  beforeEach: () => seedOutsidePlan(),
  play: async ({ canvas }) => {
    const locked = outsidePlan().filter((course) => course.access === 'bloqueado');
    await expect(await canvas.findByRole('heading', { level: 1, name: OFFER })).toBeVisible();
    await expect(canvas.getByText(`${locked.length} cursos`, { exact: false })).toBeVisible();
    // Past four, the first three by name and the rest counted.
    await expect(
      canvas.getByText(`mais ${locked.length - 3} cursos`, { exact: false }),
    ).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Desbloquear todos os cursos' })).toBeVisible();
    await expect(canvas.queryByRole('link', { name: 'Mais informações' })).toBeNull();
    await expect(canvas.queryByRole('region', { name: /Meus cursos/ })).toBeNull();
    const store = canvas.getByRole('region', { name: 'Disponíveis para você' });
    await expect(within(store).getAllByRole('link')).toHaveLength(outsidePlan().length);
  },
};

// As the API sends them: trails with their banners, locked. The billboard
// names each of them and opens the checkout of them all.
const lockedTrails = () =>
  courses
    .filter((course) => course.access === 'liberado')
    .slice(0, 3)
    .map((course) => ({ ...course, access: 'bloqueado' as const, coverUrl: banner }));

export const InicioNadaLiberadoBanners: Story = {
  name: 'Início — nenhum curso liberado, trilhas com banner',
  args: { url: '/inicio' },
  // Opening the checkout makes a Pix the tab keeps: none before, none after.
  beforeEach: () => {
    holdPix(null);
    const restore = seedOutsidePlan(lockedTrails());
    return () => {
      holdPix(null);
      restore();
    };
  },
  play: async ({ canvas, userEvent }) => {
    const billboard = (await canvas.findByRole('heading', { level: 1, name: OFFER })).closest(
      'section',
    )!;
    for (const trail of lockedTrails()) {
      await expect(within(billboard).getByText(trail.title)).toBeVisible();
    }
    await userEvent.click(canvas.getByRole('button', { name: 'Desbloquear todos os cursos' }));
    const checkout = await canvas.findByRole('dialog', { name: 'Desbloquear todos os cursos' });
    // The dialog fades in as it opens.
    await waitFor(() => expect(checkout).toBeVisible());
    await userEvent.keyboard('{Escape}');
  },
};

export const InicioNadaLiberadoCelular: Story = {
  name: 'Início — nenhum curso liberado, celular',
  args: { url: '/inicio' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  beforeEach: () => seedOutsidePlan(lockedTrails()),
};

// Only one course locked: the billboard features it, as there is nothing
// else the access would open, and leads to its page for more.
export const InicioUmCursoBloqueado: Story = {
  name: 'Início — um curso bloqueado',
  args: { url: '/inicio' },
  beforeEach: () => seedOutsidePlan(lockedTrails().slice(0, 1)),
  play: async ({ canvas }) => {
    const [only] = lockedTrails();
    await expect(await canvas.findByRole('heading', { level: 1, name: only!.title })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Desbloquear acesso' })).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Mais informações' })).toHaveAttribute(
      'href',
      `/cursos/${only!.id}`,
    );
  },
};

export const InicioSemCursos: Story = {
  name: 'Início — nenhum curso publicado',
  args: { url: '/inicio' },
  beforeEach: () => seedOutsidePlan([]),
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('heading', { level: 1, name: 'Nenhum curso por aqui ainda' }),
    ).toBeVisible();
  },
};

export const MeusCursos: Story = { name: 'Meus cursos', args: { url: '/cursos' } };

export const BuscaSemResultado: Story = {
  name: 'Meus cursos — busca sem resultado',
  args: { url: '/cursos?busca=astronomia' },
};

// Nothing in the plan: the page says so instead of blaming a search, and
// drops the progress filters; the storefront stays below.
export const MeusCursosNadaLiberado: Story = {
  name: 'Meus cursos — nenhum curso liberado',
  args: { url: '/cursos' },
  beforeEach: () => seedOutsidePlan(),
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('Nenhum curso liberado ainda')).toBeVisible();
    await expect(canvas.queryByRole('group', { name: 'Filtrar por situação' })).toBeNull();
    await expect(canvas.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
    await expect(canvas.getByRole('heading', { name: 'Disponíveis para você' })).toBeVisible();
  },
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
  name: 'Curso — bloqueado',
  args: { url: '/cursos/masterclass-negocio-digital' },
};

// The whole way in: a locked course opens the checkout, its Pix is paid,
// and "Começar a assistir" opens the course's first lesson, now unlocked.
export const CursoDesbloqueadoComPix: Story = {
  name: 'Curso — desbloqueado com Pix',
  args: { url: '/cursos/masterclass-negocio-digital' },
  beforeEach: () => {
    seedPix({ status: 'pago' });
    holdPix(null);
    return () => {
      seedPix();
      holdPix(null);
      seedCourses();
    };
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Desbloquear acesso' }));
    await expect(
      await canvas.findByText('Acesso liberado!', {}, { timeout: PIX_CHECK_EVERY_MS + 4_000 }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('link', { name: 'Começar a assistir' }));
    await expect(
      await canvas.findByRole('heading', { level: 1, name: 'Modelo de negócio do criador' }, WAIT),
    ).toBeVisible();
    await expect(canvas.queryByText('Aula bloqueada')).toBeNull();
  },
};

export const CursoEmBreve: Story = {
  name: 'Curso — em breve',
  args: { url: '/cursos/fotografia-mobile' },
};

export const CursoNaoEncontrado: Story = {
  name: 'Curso — não encontrado',
  args: { url: '/cursos/curso-que-nao-existe' },
};

/** A member who opened the account on 28 Nov and has not confirmed the e-mail yet. */
const seedUnconfirmed = () =>
  seedMember({ ...member, emailVerified: false, memberSince: '2026-11-28T10:00:00-03:00' });

// Unconfirmed, the API deletes the account a month after it opened: every
// page says until when, and leads to Minha conta.
export const InicioEmailNaoConfirmado: Story = {
  name: 'Início — e-mail não confirmado',
  args: { url: '/inicio' },
  beforeEach: seedUnconfirmed,
  play: async ({ canvas }) => {
    const banner = await canvas.findByRole('region', { name: /Confirme seu e-mail/ });
    await expect(banner).toHaveTextContent('Confirme seu e-mail até 28 de dez. de 2026.');
    await expect(within(banner).getByRole('link', { name: 'Confirmar e-mail' })).toHaveAttribute(
      'href',
      '/conta',
    );
  },
};

// Lost the e-mail, or typed it wrong: the banner's other way opens the change
// at once, on Minha conta, where the banner gives way to the e-mail card.
export const InicioEmailNaoConfirmadoTrocar: Story = {
  name: 'Início — e-mail não confirmado, trocar',
  args: { url: '/inicio' },
  beforeEach: seedUnconfirmed,
  play: async ({ canvas, userEvent }) => {
    const banner = await canvas.findByRole('region', { name: /Confirme seu e-mail/ });
    await userEvent.click(within(banner).getByRole('link', { name: 'Trocar e-mail' }));
    await expect(await canvas.findByLabelText('Novo e-mail', {}, WAIT)).toHaveFocus();
    await expect(canvas.queryByRole('region', { name: /Confirme seu e-mail/ })).toBeNull();
  },
};

export const InicioEmailNaoConfirmadoCelular: Story = {
  name: 'Início — e-mail não confirmado, celular',
  args: { url: '/inicio' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  beforeEach: seedUnconfirmed,
};

// What the API knows of the member: the username, since when, the e-mail.
export const MinhaConta: Story = {
  name: 'Minha conta',
  args: { url: '/conta' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('@ana.souza', { selector: 'p' })).toBeVisible();
    await expect(canvas.getByText('Membro desde 14 de mar. de 2026')).toBeVisible();
    await expect(canvas.getByText('Confirmado')).toBeVisible();
  },
};

// The code goes to the e-mail; a wrong one is refused, the right one confirms it.
export const MinhaContaConfirmarEmail: Story = {
  name: 'Minha conta — confirmar e-mail',
  args: { url: '/conta' },
  beforeEach: seedUnconfirmed,
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('Não confirmado')).toBeVisible();
    await expect(canvas.getByText('28 de dez. de 2026')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar código de confirmação' }));

    const field = await canvas.findByLabelText('Código de verificação', {}, WAIT);
    await expect(field).toHaveFocus();
    await userEvent.type(field, '000000');
    await userEvent.click(canvas.getByRole('button', { name: 'Confirmar e-mail' }));
    await expect(await canvas.findByText(/Código incorreto ou expirado/, {}, WAIT)).toBeVisible();

    await userEvent.type(field, mockAuth.code);
    await userEvent.click(canvas.getByRole('button', { name: 'Confirmar e-mail' }));
    await expect(await canvas.findByRole('status', {}, WAIT)).toHaveTextContent(
      'E-mail confirmado',
    );
    await expect(await canvas.findByText('Confirmado')).toBeVisible();
  },
};

// Typed wrong at sign-up: the code goes to the new address, and the change ends the session.
export const MinhaContaTrocarEmail: Story = {
  name: 'Minha conta — trocar e-mail',
  args: { url: '/conta' },
  beforeEach: seedUnconfirmed,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Trocar e-mail' }));
    const address = await canvas.findByLabelText('Novo e-mail');
    await userEvent.type(address, member.email);
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar código' }));
    await expect(await canvas.findByText('Esse já é o seu e-mail.')).toBeVisible();

    await userEvent.clear(address);
    await userEvent.type(address, 'ana.nova@email.com');
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar código' }));
    const field = await canvas.findByLabelText('Código de verificação', {}, WAIT);
    await expect(canvas.getByText('ana.nova@email.com')).toBeVisible();
    await userEvent.type(field, mockAuth.code);
    await userEvent.click(canvas.getByRole('button', { name: 'Trocar e-mail' }));
    await expect(await canvas.findByRole('status', {}, WAIT)).toHaveTextContent(
      'E-mail trocado para ana.nova@email.com',
    );
    await expect(canvas.getByRole('link', { name: 'Entrar de novo' })).toBeVisible();
  },
};

// No current password: a code goes to the e-mail, and comes back with the new password.
export const MinhaContaSenhaCodigo: Story = {
  name: 'Minha conta — alterar senha, código',
  args: { url: '/conta' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: 'Segurança' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar código' }));
    await expect(await canvas.findByLabelText('Código de verificação', {}, WAIT)).toHaveFocus();
    await expect(canvas.getByLabelText('Nova senha')).toBeVisible();
    await expect(canvas.getByRole('button', { name: /Reenviar código em/ })).toBeDisabled();
  },
};

export const MinhaContaSenha: Story = {
  name: 'Minha conta — alterar senha',
  args: { url: '/conta' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: 'Segurança' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Enviar código' }));
    const field = await canvas.findByLabelText('Código de verificação', {}, WAIT);
    await userEvent.type(field, mockAuth.code);
    await userEvent.type(canvas.getByLabelText('Nova senha'), 'nova-senha-123');
    await userEvent.type(canvas.getByLabelText('Confirmar nova senha'), 'nova-senha-123');
    await userEvent.click(canvas.getByRole('button', { name: 'Atualizar senha' }));
    await expect(await canvas.findByRole('status', {}, WAIT)).toHaveTextContent('Senha atualizada');
    await expect(canvas.getByRole('button', { name: 'Enviar código' })).toBeVisible();
  },
};

// The Creator's notices: read only, newest first, the photo the channel's own.
// Opening the page marks them read, which clears the count on the Avisos link.
export const Avisos: Story = {
  name: 'Avisos',
  args: { url: '/avisos' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('heading', { level: 1, name: 'Avisos' })).toBeVisible();
    const notices = within(
      canvas.getByRole('list', { name: `Avisos de ${platform.creator.name}` }),
    ).getAllByRole('listitem');
    await expect(notices[0]).toHaveTextContent(/Hoje às 20h tem mentoria ao vivo/);
    await expect(canvas.queryByRole('textbox')).toBeNull();
    const [photo] = canvas.getAllByRole('img', { name: platform.creator.name });
    await waitFor(() => expect((photo as HTMLImageElement).naturalWidth).toBeGreaterThan(0));
    await waitFor(() => expect(canvas.getByRole('link', { name: 'Avisos' })).toBeVisible());
  },
};

// A video the Creator sent: an HLS playlist, played by the lessons' player
// so it plays in any browser.
export const AvisosComVideo: Story = {
  name: 'Avisos — com vídeo',
  args: { url: '/avisos' },
  beforeEach: () => {
    seedNotices([
      {
        id: 'aviso-video',
        text: 'Um recado rápido sobre a mentoria de hoje.',
        sentAt: '2026-11-19T09:00:00-03:00',
        attachment: { type: 'video', url: exampleVideoUrl },
      },
      ...notices,
    ]);
    return () => seedNotices();
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(
      await canvas.findByText('Um recado rápido sobre a mentoria de hoje.'),
    ).toBeVisible();
    // The skin's play button is in its shadow root: the media element is played directly.
    const media = await waitFor(
      () => {
        const found = canvasElement.querySelector<HTMLVideoElement>('hlsjs-video');
        expect(found).not.toBeNull();
        return found!;
      },
      { timeout: 10_000 },
    );
    media.muted = true;
    await waitFor(() => media.play(), { timeout: 10_000 });
    await waitFor(() => expect(media.currentTime).toBeGreaterThan(0.5), { timeout: 10_000 });
  },
};

export const AvisosVazio: Story = {
  name: 'Avisos — nenhum ainda',
  args: { url: '/avisos' },
  beforeEach: () => {
    seedNotices([], 0);
    return () => seedNotices();
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('Nenhum aviso por enquanto')).toBeVisible();
  },
};

// A channel with no profile photo: the avatars show the creator's initials.
export const AvisosSemFoto: Story = {
  name: 'Avisos — criador sem foto',
  args: { url: '/avisos' },
  beforeEach: () => {
    seedCreatorPhoto(null);
    return () => seedCreatorPhoto();
  },
  play: async ({ canvas }) => {
    await canvas.findByRole('heading', { level: 1, name: 'Avisos' });
    await expect(canvas.queryByRole('img', { name: platform.creator.name })).toBeNull();
  },
};

export const AvisosCelular: Story = {
  name: 'Avisos — celular',
  args: { url: '/avisos' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

// Notices the member has not opened are counted on the Avisos link.
export const InicioAvisosNaoLidos: Story = {
  name: 'Início — avisos não lidos',
  args: { url: '/inicio' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'Avisos, 2 não lidos' })).toBeVisible();
  },
};

// The bell counts what is new; opening it lists the notifications and clears the count.
export const Notificacoes: Story = {
  name: 'Notificações',
  args: { url: '/inicio' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Notificações, 2 novas' }));
    await expect(
      await shown(canvas, `${platform.creator.name} publicou uma nova aula`),
    ).toBeVisible();
    await expect(await shown(canvas, '@marina.reis curtiu seu comentário')).toBeVisible();
    await waitFor(() =>
      expect(canvas.getByRole('button', { name: 'Notificações' })).toBeInTheDocument(),
    );
  },
};

export const NotificacoesVazias: Story = {
  name: 'Notificações — nenhuma ainda',
  args: { url: '/inicio' },
  beforeEach: () => {
    seedNotifications([]);
    return () => seedNotifications();
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Notificações' }));
    await expect(await shown(canvas, 'Nenhuma notificação por enquanto.')).toBeVisible();
  },
};

export const NotificacoesCelular: Story = {
  ...Notificacoes,
  name: 'Notificações — celular',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

// What the bell tells about: a switch per group of the API's kinds.
export const MinhaContaNotificacoes: Story = {
  name: 'Minha conta — notificações',
  args: { url: '/conta' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: 'Notificações' }));
    const live = await canvas.findByRole('switch', { name: 'Ao vivo' });
    await expect(live).toBeChecked();
    await userEvent.click(live);
    await userEvent.click(canvas.getByRole('button', { name: 'Salvar preferências' }));
    await expect(await canvas.findByRole('status')).toHaveTextContent('Preferências salvas');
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
