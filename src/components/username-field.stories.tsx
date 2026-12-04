import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, fn } from 'storybook/test';

import { mockAuth } from '../lib/mock-data';
import { UsernameField } from './username-field';

// The username field of the sign-up form and of the page a Google sign-up
// makes its username on. The lookup reads the example data: every valid
// name is free but `mockAuth.takenUsername`.

const meta = {
  component: UsernameField,
  args: { onEdit: fn() },
  decorators: [
    (Story) => (
      <div class="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UsernameField>;

export default meta;
type Story = StoryObj<typeof meta>;

const WAIT = { timeout: 5000 };

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveValue('');
    await expect(
      canvas.getByText('De 3 a 30 caracteres: letras minúsculas, números, ponto e sublinhado.'),
    ).toBeVisible();
  },
};

/** A free name, looked up as typing pauses; a phone's capital first letter comes out lowercase. */
export const Disponivel: Story = {
  name: 'Disponível',
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Nome de usuário'), 'Ana.lima');
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveValue('ana.lima');
    await expect(await canvas.findByText('@ana.lima está disponível', {}, WAIT)).toBeVisible();
    await expect(args.onEdit).toHaveBeenCalled();
  },
};

export const EmUso: Story = {
  name: 'Em uso',
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText('Nome de usuário'), mockAuth.takenUsername);
    await expect(
      await canvas.findByText(`@${mockAuth.takenUsername} já está em uso`, {}, WAIT),
    ).toBeVisible();
  },
};

/** What the form found on submit, in place of the availability line. */
export const ComProblema: Story = {
  name: 'Com problema',
  args: { problem: 'Esse nome de usuário já está em uso. Escolha outro.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      'Esse nome de usuário já está em uso. Escolha outro.',
    );
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveAttribute('aria-invalid', 'true');
  },
};
