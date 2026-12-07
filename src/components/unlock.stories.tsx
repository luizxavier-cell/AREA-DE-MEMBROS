import { createRouter, memoryHistory } from '@solidjs/router';
import { createJSXDecorator, type Meta, type StoryObj } from 'storybook-solidjs-vite';
import { Loading } from 'solid-js';
import { expect, fn, waitFor } from 'storybook/test';

import examplePixQr from '../assets/demo-pix-qr.svg';
import type { PixCharge } from '../lib/types';
import { seedCourses, seedPix, type ExamplePix } from '../server/example-backend';
import {
  OfferNote,
  PIX_CHECK_EVERY_MS,
  PixPayment,
  UnlockButton,
  UnlockDialog,
  holdPix,
} from './unlock';

// The checkout of the lifetime access, fed by the example backend
// (src/server/example-backend.ts), whose Pix pays nothing. Each story sets
// how its Pix behaves and starts with no Pix kept in the tab; a paid Pix
// unlocks the example courses, so they are restored on the way out.

/** A Pix the tab kept from before, as a reload finds it. */
const keptPix: PixCharge = {
  code: 'OR-0123456789abcdef',
  copyPaste: '00020126-PIX-DE-EXEMPLO-SEM-COBRANCA-0123456789abcdef-5303986-5802BR-63040123',
  qrImage: examplePixQr,
  totalCents: 23_880,
};

const pixAs =
  (next: ExamplePix = {}, kept: PixCharge | null = null) =>
  () => {
    seedPix(next);
    holdPix(kept);
    return () => {
      seedPix();
      holdPix(null);
      seedCourses();
    };
  };

/** The data layer's queries live in a router: one per story, on no page of the app. */
const withRouter = createJSXDecorator((Story) => {
  const Router = createRouter({
    routes: [{ path: '*', component: () => <Story /> }],
    history: memoryHistory('/'),
  });
  return <Router>{(route) => route.children}</Router>;
});

/** The wait for the checkout's next look at the Pix, and the answer. */
const NEXT_CHECK = { timeout: PIX_CHECK_EVERY_MS + 3_000 };

const meta = {
  component: UnlockDialog,
  subcomponents: { UnlockButton, OfferNote, PixPayment },
  // An open modal makes the page behind it inert: one per page, never a docs page of them.
  tags: ['!autodocs'],
  decorators: [withRouter],
  parameters: { layout: 'fullscreen' },
  args: { open: true, onOpenChange: fn() },
  beforeEach: pixAs(),
} satisfies Meta<typeof UnlockDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The Pix made, waiting for the bank: the QR code leads on a larger screen. */
export const PixReady: Story = {
  name: 'Pix pronto',
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('Aguardando seu pagamento')).toBeVisible();
    await expect(canvas.getByRole('dialog', { name: 'Desbloquear todos os cursos' })).toBeVisible();
    await expect(canvas.getByText('R$ 238,80')).toBeVisible();
    await expect(canvas.getByRole('img', { name: 'QR code do Pix' })).toBeVisible();
    const code = canvas.getByRole<HTMLInputElement>('textbox', { name: 'Pix Copia e Cola' });
    await expect(code.value).toContain('PIX-DE-EXEMPLO');
  },
};

/** On a phone the code leads, and the QR code waits behind a button. */
export const PixReadyPhone: Story = {
  name: 'Pix pronto — celular',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
  play: async ({ canvas, userEvent }) => {
    const toggle = await canvas.findByRole('button', { name: 'Mostrar QR code' });
    await expect(canvas.getByAltText('QR code do Pix')).not.toBeVisible();
    await userEvent.click(toggle);
    await expect(canvas.getByRole('img', { name: 'QR code do Pix' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Ocultar QR code' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  },
};

const writeText = fn(async (_text: string) => {});

/** "Copiar código" puts the code on the clipboard and says so on the button. */
export const CopiesTheCode: Story = {
  name: 'Copia o código',
  beforeEach: () => {
    writeText.mockClear();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    return () => {
      delete (navigator as { clipboard?: unknown }).clipboard;
    };
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Copiar código' }));
    await expect(writeText).toHaveBeenCalledWith(expect.stringContaining('PIX-DE-EXEMPLO'));
    await expect(canvas.getByRole('button', { name: 'Copiado!' })).toBeVisible();
  },
};

export const MakingThePix: Story = {
  name: 'Gerando o Pix',
  beforeEach: pixAs({ stalls: true }),
  play: async ({ canvas }) => {
    const making = await canvas.findByText('Gerando o Pix…');
    // The dialog fades in as it opens.
    await waitFor(() => expect(making).toBeVisible());
  },
};

/** The API made no Pix: the member tries again, and this time it comes. */
export const NoPixMade: Story = {
  name: 'Pix não gerado',
  beforeEach: pixAs({ fails: true }),
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Não foi possível gerar o Pix.',
    );
    seedPix();
    await userEvent.click(canvas.getByRole('button', { name: 'Tentar de novo' }));
    await expect(await canvas.findByText('Aguardando seu pagamento')).toBeVisible();
  },
};

/**
 * The creator has no Pix key in their Mercado Pago account yet: the checkout
 * says Pix is not available and offers no new try, only the way out.
 */
export const PixUnavailable: Story = {
  name: 'Pix indisponível',
  beforeEach: pixAs({ unavailable: true }),
  play: async ({ args, canvas, userEvent }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'O pagamento por Pix ainda não está disponível.',
    );
    await expect(canvas.getByText('Volte mais tarde para desbloquear os cursos.')).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Entendi' }));
    await expect(args.onOpenChange).toHaveBeenCalledWith(false);
  },
};

/** The Pix expired while the checkout was open: a new one replaces it. */
export const PixExpired: Story = {
  name: 'Pix expirado',
  beforeEach: pixAs({ status: 'expirado' }),
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole('alert', {}, NEXT_CHECK)).toHaveTextContent(
      'Este Pix expirou.',
    );
    seedPix();
    await userEvent.click(canvas.getByRole('button', { name: 'Gerar novo Pix' }));
    await expect(await canvas.findByText('Aguardando seu pagamento')).toBeVisible();
  },
};

/**
 * Paid: the checkout says the courses are open, and its button takes the
 * member to them, closing it.
 */
export const Paid: Story = {
  name: 'Pago',
  beforeEach: pixAs({ status: 'pago' }, keptPix),
  play: async ({ args, canvas, userEvent }) => {
    await expect(await canvas.findByText('Acesso liberado!')).toBeVisible();
    const start = canvas.getByRole('button', { name: 'Começar a assistir' });
    await expect(start).toHaveFocus();
    await userEvent.click(start);
    await expect(args.onOpenChange).toHaveBeenCalledWith(false);
  },
};

/**
 * The button that opens the checkout, with the line that goes under it.
 * Escape closes the checkout and gives the focus back to the button.
 */
export const Button: Story = {
  name: 'Botão',
  parameters: { layout: 'centered' },
  render: () => (
    <Loading>
      <div class="flex max-w-sm flex-col items-start gap-3">
        <UnlockButton />
        <OfferNote />
      </div>
    </Loading>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText('R$ 238,80')).toBeVisible();
    const opener = canvas.getByRole('button', { name: 'Desbloquear acesso' });
    await userEvent.click(opener);
    await expect(await canvas.findByText('Aguardando seu pagamento')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(canvas.queryByRole('dialog')).toBeNull();
    await expect(opener).toHaveFocus();
  },
};
