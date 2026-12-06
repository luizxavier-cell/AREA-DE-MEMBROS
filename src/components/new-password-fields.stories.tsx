import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { NewPasswordFields } from './new-password-fields';

// The new password and its confirmation, on the reset page and in Minha conta.

const meta = {
  component: NewPasswordFields,
  args: { email: 'ana.souza@email.com', errors: {} },
  decorators: [
    (Story) => (
      <form class="grid w-80 gap-5">
        <Story />
      </form>
    ),
  ],
} satisfies Meta<typeof NewPasswordFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByLabelText('Nova senha');
    await userEvent.type(field, 'nova-senha-123');
    await expect(field).toHaveValue('nova-senha-123');
    await expect(field).toHaveAttribute('autocomplete', 'new-password');
  },
};

export const SenhaCurta: Story = {
  name: 'Senha curta',
  args: { errors: { password: 'A nova senha precisa ter pelo menos 8 caracteres.' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      'A nova senha precisa ter pelo menos 8 caracteres.',
    );
  },
};

export const SenhasDiferentes: Story = {
  name: 'Senhas diferentes',
  args: { errors: { confirmation: 'As senhas não conferem.' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Confirmar nova senha')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  },
};
