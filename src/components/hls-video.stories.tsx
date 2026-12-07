import { createJSXDecorator, type Meta, type StoryObj } from 'storybook-solidjs-vite';
import { expect, waitFor } from 'storybook/test';

import { exampleVideoUrl } from '../lib/mock-data';
import { HlsVideo } from './hls-video';

// The example stream (public/media/exemplo): six seconds of a gradient, in
// one-second segments, served by this Storybook.

const meta = {
  component: HlsVideo,
  decorators: [
    createJSXDecorator((Story) => (
      <div class="relative aspect-video w-[32rem] max-w-full overflow-hidden rounded-xl bg-black">
        <Story />
      </div>
    )),
  ],
  args: { src: exampleVideoUrl },
} satisfies Meta<typeof HlsVideo>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The media element, once the player is ready: its play button is in the skin's shadow root. */
async function mediaOf(canvasElement: HTMLElement) {
  const media = await waitFor(
    () => {
      const found = canvasElement.querySelector<HTMLVideoElement>('hlsjs-video');
      expect(found).not.toBeNull();
      return found!;
    },
    { timeout: 10_000 },
  );
  media.muted = true;
  return media;
}

/** An HLS stream, played through hls.js where the browser has no HLS of its own. */
export const Default: Story = {
  name: 'Tocando',
  play: async ({ canvasElement }) => {
    const media = await mediaOf(canvasElement);
    await waitFor(() => media.play(), { timeout: 10_000 });
    await waitFor(() => expect(media.currentTime).toBeGreaterThan(0.5), { timeout: 10_000 });
  },
};

/**
 * A teaser: the URL's `max_msec` says where the free part ends. The player
 * pauses there and shows what `paywall` draws, which can play it again.
 */
export const Teaser: Story = {
  name: 'Prévia',
  args: {
    src: `${exampleVideoUrl}?max_msec=1500`,
    paywall: (replay) => (
      <div class="flex size-full flex-col items-center justify-center gap-3 bg-black/85 text-white">
        <p>Fim da prévia</p>
        <button type="button" class="rounded-md border px-3 py-1.5 text-sm" onClick={replay}>
          Ver de novo
        </button>
      </div>
    ),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const media = await mediaOf(canvasElement);
    await waitFor(() => media.play(), { timeout: 10_000 });

    await expect(await canvas.findByText('Fim da prévia', {}, { timeout: 10_000 })).toBeVisible();
    await expect(media.paused).toBe(true);
    await expect(media.currentTime).toBeGreaterThanOrEqual(1.5);
    await expect(media.currentTime).toBeLessThan(2);

    await userEvent.click(canvas.getByRole('button', { name: 'Ver de novo' }));
    await waitFor(() => expect(canvas.queryByText('Fim da prévia')).toBeNull());
    await waitFor(() => expect(media.paused).toBe(false));
  },
};
