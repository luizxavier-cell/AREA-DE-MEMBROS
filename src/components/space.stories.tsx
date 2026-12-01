import type { Meta, StoryObj } from 'storybook-solidjs-vite';

import { Rocket } from './space';

// The brand's rocket, always over the space blue (`dark luxe`): the small one
// heads the Wordmark; the high-definition one fills the sign-in panel.

const meta = {
  component: Rocket,
  decorators: [
    (Story) => (
      <div class="dark luxe flex justify-center bg-background p-16 text-foreground">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Rocket>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The logo's size, as the header and the sidebar show it. */
export const Logo: Story = {
  args: { class: 'w-8' },
};

/** The sign-in panel's rocket: seams, rivets, a metal porthole and a layered flame. */
export const AltaDefinicao: Story = {
  name: 'Alta definição',
  args: { hd: true, class: 'w-80' },
};
