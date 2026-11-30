import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect } from 'storybook/test';

import { platform } from '../lib/config';
import { SiteFooter } from './site-footer';

// The foot shared by the landing page and the members area. It is space blue
// in both of the platform's themes: switch the toolbar's theme to compare.

const meta = {
  component: SiteFooter,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SiteFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As in the members area: still stars over the space blue, the page's gutters. */
export const Plataforma: Story = {
  name: 'Plataforma',
  args: { class: 'starry bg-background', contentClass: 'px-4 sm:px-6 lg:px-12' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('contentinfo')).toHaveTextContent(platform.name);
    await expect(canvas.getByRole('link', { name: platform.supportEmail })).toHaveAttribute(
      'href',
      `mailto:${platform.supportEmail}`,
    );
  },
};

/** As on the landing page: over its own sky, with the disclaimer under the brand. */
export const Landing: Story = {
  name: 'Landing, com aviso',
  args: {
    class: 'bg-background',
    contentClass: 'mx-auto w-full max-w-6xl px-5 sm:px-8',
    children: (
      <p class="max-w-3xl text-xs">
        Os resultados variam de pessoa para pessoa e dependem de dedicação, experiência e
        investimento em anúncios. Nada nesta página é promessa ou garantia de ganhos.
      </p>
    ),
  },
};

/** On a phone the brand and the address stack. */
export const Celular: Story = {
  name: 'Celular',
  args: Plataforma.args,
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};
