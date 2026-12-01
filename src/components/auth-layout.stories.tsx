import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { AuthLayout } from './auth-layout';

// The frame of the sign-in and password reset screens: the form on one side
// and, from lg up, the brand's rocket over outer space on the other. The
// screens themselves are in Telas/Acesso.

const meta = {
  component: AuthLayout,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AuthLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: (
      <div class="flex flex-col gap-2 text-center">
        <h1 class="text-2xl font-semibold tracking-tight">Entre na sua conta</h1>
        <p class="text-sm text-muted-foreground">O formulário da tela fica aqui.</p>
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Entre na sua conta' })).toBeVisible();
  },
};
