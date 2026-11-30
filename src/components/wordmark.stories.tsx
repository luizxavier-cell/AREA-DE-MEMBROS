import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { platform } from '../lib/config';
import { Wordmark } from './wordmark';

// The brand as it heads the landing page and the platform's chrome: always
// over the space blue (`dark luxe`), whatever the page's theme.

const meta = {
  component: Wordmark,
  decorators: [
    (Story) => (
      <div class="dark luxe bg-background p-6 text-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Wordmark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(platform.name)).toBeVisible();
  },
};

/** The phone header's size: tighter capitals, so the bar's buttons still fit. */
export const Compacta: Story = {
  name: 'Compacta (header do celular)',
  args: { class: 'gap-2.5 text-[0.6875rem] tracking-[0.18em]' },
};
