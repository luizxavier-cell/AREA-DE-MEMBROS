import { Title } from '@solidjs/meta';
import { revalidate, type RouteDefinition } from '@solidjs/router';
import { For, Match, Show, Switch, createMemo, createSignal, onSettled } from 'solid-js';
import { Megaphone } from 'lucide';

import { HlsVideo } from '../../components/hls-video';
import { PageHeader } from '../../components/site-header';
import { Icon } from '../../components/ui/icon';
import { Avatar, Empty } from '../../components/ui/misc';
import { getCreatorPhoto, getNotices, getNoticesTicket, markNoticesRead } from '../../lib/api';
import { platform } from '../../lib/config';
import { connectLiveNotices } from '../../lib/live-notices';
import { MEDIA_RENEWAL_INTERVAL_MS, isMediaUrlExpired } from '../../lib/media';
import { fromBroadcast, mergeNotices } from '../../lib/notices';
import type { Notice } from '../../lib/types';
import { formatDay, formatTime } from '../../lib/utils';

export const route = {
  preload: () => {
    void getNotices();
    void getCreatorPhoto();
  },
} satisfies RouteDefinition;

/**
 * The Creator's notices to the member, newest first. They are the API's
 * direct messages between the member and the channel, read here only: the
 * member has no field to answer. Opening the page marks them read, and while
 * it is open a notice the Creator sends shows at the top as it arrives.
 */
export default function NoticesPage() {
  const loaded = createMemo(() => getNotices());
  const photo = createMemo(() => getCreatorPhoto());
  const [arrived, setArrived] = createSignal<Notice[]>([]);
  // What the API answers last wins: a re-read brings attachments signed again.
  const notices = createMemo(() => mergeNotices(arrived(), loaded()));
  const creator = platform.creator;

  // An attachment's URL ends three hours after the API signed it, and the
  // media Worker refuses it from then on: one that fails past then has the
  // notices read again, which signs every URL anew.
  let renewedAt = 0;
  const renewIfExpired = (url: string) => {
    if (!isMediaUrlExpired(url) || Date.now() - renewedAt < MEDIA_RENEWAL_INTERVAL_MS) return;
    renewedAt = Date.now();
    void revalidate(getNotices.key);
  };

  onSettled(() => {
    void markNoticesRead();
    return connectLiveNotices({
      ticket: getNoticesTicket,
      onMessage: (message) => {
        const notice = fromBroadcast(message);
        if (!notice) return;
        setArrived((list) => [...list, notice]);
        void markNoticesRead();
      },
      onReconnect: () => void revalidate(getNotices.key),
    });
  });

  return (
    <>
      <Title>{`Avisos · ${platform.name}`}</Title>

      <div class="flex flex-1 flex-col gap-6 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-10">
        <PageHeader title="Avisos" description={`Mensagens de ${creator.name} para você.`} />

        <Show
          when={notices().length > 0}
          fallback={
            <Empty
              level={2}
              icon={<Icon icon={Megaphone} />}
              title="Nenhum aviso por enquanto"
              description={`Quando ${creator.name} enviar um aviso, ele aparece aqui.`}
            />
          }
        >
          <ol aria-label={`Avisos de ${creator.name}`} class="flex max-w-2xl flex-col gap-4">
            <For each={notices()}>
              {(notice) => (
                <li>
                  <article class="rounded-xl border bg-card p-4 text-card-foreground sm:p-5">
                    <header class="flex items-center gap-3">
                      <Avatar
                        name={creator.name}
                        src={photo() ?? undefined}
                        class="size-9"
                        fallbackClass="bg-primary/15 text-primary"
                      />
                      <div class="min-w-0">
                        <p class="truncate text-sm leading-tight font-semibold">{creator.name}</p>
                        <time datetime={notice.sentAt} class="text-xs text-muted-foreground">
                          {`${formatDay(notice.sentAt)}, ${formatTime(notice.sentAt)}`}
                        </time>
                      </div>
                    </header>
                    <Show when={notice.text}>
                      <p class="mt-3 text-[0.9375rem] leading-relaxed wrap-break-word whitespace-pre-wrap">
                        {notice.text}
                      </p>
                    </Show>
                    <NoticeMedia notice={notice} onFailed={renewIfExpired} />
                  </article>
                </li>
              )}
            </For>
          </ol>
        </Show>
      </div>
    </>
  );
}

/**
 * What a notice brings besides its words: a GIF, a picture, an audio or a
 * video. `onFailed` hears of an attachment that did not load, with its URL.
 */
function NoticeMedia(props: { notice: Notice; onFailed: (url: string) => void }) {
  const media = 'mt-3 max-h-96 max-w-full rounded-lg';
  return (
    <Switch>
      <Match when={props.notice.gifUrl}>
        {(url) => <img src={url()} alt="GIF" loading="lazy" class={media} />}
      </Match>
      <Match when={props.notice.attachment}>
        {(attachment) => (
          <Switch>
            <Match when={attachment().type === 'image'}>
              <img
                src={attachment().url}
                alt={`Imagem enviada por ${platform.creator.name}`}
                loading="lazy"
                class={media}
                onError={() => props.onFailed(attachment().url)}
              />
            </Match>
            <Match when={attachment().type === 'audio'}>
              <audio
                controls
                preload="none"
                src={attachment().url}
                class="mt-3 w-full"
                onError={() => props.onFailed(attachment().url)}
              >
                <track kind="captions" />
              </audio>
            </Match>
            <Match when={attachment().type === 'video'}>
              {/* An HLS playlist, like a lesson's: the same player plays it in any browser. */}
              <div class="relative mt-3 aspect-video w-full overflow-hidden rounded-lg bg-black">
                <HlsVideo
                  src={attachment().url}
                  onExpired={() => props.onFailed(attachment().url)}
                />
              </div>
            </Match>
          </Switch>
        )}
      </Match>
    </Switch>
  );
}
