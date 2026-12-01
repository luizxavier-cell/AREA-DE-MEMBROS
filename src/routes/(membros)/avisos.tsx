import { Title } from '@solidjs/meta';
import { revalidate, type RouteDefinition } from '@solidjs/router';
import { For, Match, Show, Switch, createMemo, createSignal, onSettled } from 'solid-js';
import { Megaphone } from 'lucide';

import { PageHeader } from '../../components/site-header';
import { Icon } from '../../components/ui/icon';
import { Avatar, Empty } from '../../components/ui/misc';
import { getCreatorPhoto, getNotices, getNoticesTicket, markNoticesRead } from '../../lib/api';
import { platform } from '../../lib/config';
import { connectLiveNotices } from '../../lib/live-notices';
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
  const notices = createMemo(() => mergeNotices(loaded(), arrived()));
  const creator = platform.creator;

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
                    <NoticeMedia notice={notice} />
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

/** What a notice brings besides its words: a GIF, a picture, an audio or a video. */
function NoticeMedia(props: { notice: Notice }) {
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
              />
            </Match>
            <Match when={attachment().type === 'audio'}>
              <audio controls preload="none" src={attachment().url} class="mt-3 w-full">
                <track kind="captions" />
              </audio>
            </Match>
            <Match when={attachment().type === 'video'}>
              <video
                controls
                playsinline
                preload="metadata"
                src={attachment().url}
                class={`${media} w-full bg-black`}
              >
                <track kind="captions" />
              </video>
            </Match>
          </Switch>
        )}
      </Match>
    </Switch>
  );
}
