import type { JSX } from '@solidjs/web';
import { Show, createMemo, createSignal, onSettled } from 'solid-js';

import { MEDIA_RENEWAL_INTERVAL_MS, isMediaUrlExpired, mediaUrlTeaserMs } from '../lib/media';

export type HlsVideoProps = {
  /**
   * What to play: an HLS playlist (`.m3u8`) from the media Worker, which
   * rewrites it so every segment carries the URL's token. Any other URL (an
   * mp4) the browser plays itself.
   */
  src: string;
  /**
   * Told when the URL's token ended: the Worker then refuses it (410). A URL
   * signed again, if it resolves to one, is played on from where it stopped.
   */
  onExpired?: () => Promise<string | null> | void;
  /** What shows until the player is ready; `note` says why when it could not load. */
  placeholder?: (note: string | undefined) => JSX.Element;
  /**
   * Shown over the player once a teaser (a URL with `max_msec`) has played to
   * its end, which pauses it there; `replay` plays it again from the start.
   */
  paywall?: (replay: () => void) => JSX.Element;
};

/** What the player says when its code could not be loaded. */
const PLAYER_FAILED = 'Não foi possível carregar o player. Recarregue a página.';

/** The HTTP status of the load that failed, when hls.js made it (not native HLS). */
const httpStatus = (event: Event): number | undefined =>
  (event as ErrorEvent).error?.data?.response?.code;

/** The `<video>` inside `<hlsjs-video>`, which is what an iPhone plays fullscreen. */
type InnerVideo = HTMLVideoElement & {
  webkitDisplayingFullscreen?: boolean;
  webkitExitFullscreen?: () => void;
};

/** Brings the player back into the page, where what is drawn over it shows. */
function leaveFullscreen(media: HTMLVideoElement & { target?: InnerVideo | null }) {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  if (media.target?.webkitDisplayingFullscreen) media.target.webkitExitFullscreen?.();
}

/**
 * Video.js playing a stream, filling its parent, which is positioned and
 * sized (an aspect-video box). The server and the first client render show
 * the placeholder; the player replaces it once its custom elements are
 * registered. `hlsjs-video` uses hls.js where the browser has MSE and falls
 * back to native HLS elsewhere (older iPhones).
 *
 * When the URL's token ends, the next segment is refused with a 410 and
 * playback fails. Native HLS gives no status, so a URL past its `exp` counts
 * as ended too.
 */
export function HlsVideo(props: HlsVideoProps) {
  const [status, setStatus] = createSignal<'loading' | 'ready' | 'failed'>('loading');
  // The URL playing: `src`, until its token ends and another is signed.
  const [src, setSrc] = createSignal(() => props.src);
  const teaserEnd = createMemo(() => mediaUrlTeaserMs(src()));
  // Whether the teaser played to its end; a new URL starts over.
  const [paywalled, setPaywalled] = createSignal(() => {
    src();
    return false;
  });
  let media: HTMLVideoElement | undefined;
  let renewedAt = 0;

  onSettled(() => {
    import('./video-player-elements').then(
      () => setStatus('ready'),
      () => setStatus('failed'),
    );
  });

  async function renewIfExpired(event: Event) {
    const failed = src();
    const expired = httpStatus(event) === 410 || isMediaUrlExpired(failed);
    if (!expired || !props.onExpired || !media) return;
    if (Date.now() - renewedAt < MEDIA_RENEWAL_INTERVAL_MS) return;
    renewedAt = Date.now();

    const element = media;
    const position = element.currentTime;
    const playing = !element.paused;
    const renewed = await Promise.resolve(props.onExpired()).catch(() => null);
    // Another video may have opened meanwhile.
    if (!renewed || src() !== failed) return;

    element.addEventListener(
      'loadedmetadata',
      () => {
        element.currentTime = position;
        if (playing) element.play().catch(() => {});
      },
      { once: true },
    );
    setSrc(renewed);
  }

  /** Stops a teaser where the creator set it to end, and puts the paywall up. */
  function stopAtTeaserEnd() {
    const end = teaserEnd();
    if (end === undefined || !media || paywalled()) return;
    if (!media.ended && media.currentTime * 1000 < end) return;
    media.pause();
    leaveFullscreen(media);
    setPaywalled(true);
  }

  function replay() {
    if (!media) return;
    setPaywalled(false);
    media.currentTime = 0;
    media.play().catch(() => {});
  }

  return (
    <Show
      when={status() === 'ready'}
      fallback={props.placeholder?.(status() === 'failed' ? PLAYER_FAILED : undefined)}
    >
      <media-i18n lang="pt-BR">
        <video-player>
          <video-skin class="absolute inset-0 block size-full [--media-border-radius:0] [--media-font-family:var(--font-sans)]">
            <hlsjs-video
              ref={(element) => (media = element)}
              src={src()}
              playsinline
              onError={(event) => void renewIfExpired(event)}
              onTimeUpdate={stopAtTeaserEnd}
              onEnded={stopAtTeaserEnd}
            />
          </video-skin>
        </video-player>
      </media-i18n>
      <Show when={paywalled() && props.paywall}>
        {(paywall) => <div class="absolute inset-0 z-10">{paywall()(replay)}</div>}
      </Show>
    </Show>
  );
}
