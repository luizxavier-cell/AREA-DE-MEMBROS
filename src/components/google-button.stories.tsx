import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { GoogleButton } from './google-button';

// The link that starts a Google sign-in, on the sign-in and sign-up pages.

const meta = {
  component: GoogleButton,
  args: { children: 'Entrar com Google' },
  decorators: [
    (Story) => (
      <div class="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GoogleButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On the sign-in page. A server route, so a full navigation. */
export const Default: Story = {
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Entrar com Google' });
    await expect(link).toHaveAttribute('href', '/entrar-com-google');
    await expect(link).toHaveAttribute('rel', 'external');
  },
};

/** On the sign-up page: the same route opens the account the first time. */
export const NoCadastro: Story = {
  name: 'No cadastro',
  args: { children: 'Continuar com Google' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Continuar com Google' })).toHaveAttribute(
      'href',
      '/entrar-com-google',
    );
  },
};
