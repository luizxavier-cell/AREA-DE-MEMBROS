import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { ThemeToggle } from './theme-toggle';

// The light/dark switch. Its icon and label follow the page's theme (the
// `dark` class on <html>), also inside the platform's always-dark chrome.

const meta = {
  component: ThemeToggle,
} satisfies Meta<typeof ThemeToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On the page: offers the theme the page is not in. */
export const Default: Story = {
  play: async ({ canvas }) => {
    const dark = document.documentElement.classList.contains('dark');
    await expect(
      canvas.getByRole('button', { name: dark ? 'Ativar tema claro' : 'Ativar tema escuro' }),
    ).toBeVisible();
  },
};

/** Inside the header's space blue it still reads the page's theme, not the header's. */
export const NaMolduraEscura: Story = {
  name: 'Na moldura escura',
  decorators: [
    (Story) => (
      <div class="dark luxe flex h-16 items-center bg-background px-4 text-foreground">
        <Story />
      </div>
    ),
  ],
  play: Default.play,
};
