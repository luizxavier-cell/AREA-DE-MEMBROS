import { revalidate } from '@solidjs/router';
import { For, Show, createMemo, createSignal, createUniqueId } from 'solid-js';
import type { JSX } from '@solidjs/web';
import {
  Bell,
  BookOpen,
  CalendarPlus,
  CircleQuestionMark,
  House,
  LogOut,
  Megaphone,
  Search,
  UserRound,
} from 'lucide';

import {
  getMember,
  getNextLive,
  getNotifications,
  getUnreadNotifications,
  markNotificationsSeen,
} from '../lib/api';
import { googleCalendarUrl } from '../lib/calendar';
import { unreadLabel } from '../lib/notifications';
import type { Member, MemberNotification } from '../lib/types';
import { cn, formatAgo, formatDateTime } from '../lib/utils';
import { paths } from '../router';
import { ThemeToggle } from './theme-toggle';
import { buttonVariants } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Icon } from './ui/icon';
import { Avatar } from './ui/misc';
import { Wordmark } from './wordmark';

/**
 * The main sections: the desktop sidebar's links and the phone's tabs.
 * `unread` marks the one that counts what the member has not opened.
 */
export const navLinks = () => [
  { label: 'Início', href: String(paths.inicio()), icon: House },
  { label: 'Meus cursos', href: String(paths.cursos()), icon: BookOpen },
  { label: 'Ajuda', href: String(paths.ajuda()), icon: CircleQuestionMark },
  { label: 'Avisos', href: String(paths.avisos()), icon: Megaphone, unread: true },
];

/**
 * A count on an icon (unread notices, unseen notifications), in the chrome's
 * own `dark luxe`; nothing at zero. Only a picture: CSS draws the number
 * (`content: attr(data-count)`, as Avatar draws initials), so it never joins
 * the visible text of the link or button around it, whose name says the
 * count instead (unreadName).
 */
export function UnreadBadge(props: { count: number; class?: string }) {
  return (
    <Show when={props.count > 0}>
      <span
        aria-hidden="true"
        data-count={unreadLabel(props.count)}
        class={cn(
          'absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-highlight px-1 text-[0.625rem] leading-none font-semibold text-background tabular-nums ring-2 ring-background before:content-[attr(data-count)]',
          props.class,
        )}
      />
    </Show>
  );
}

/** A name that says the count: "Avisos, 2 não lidos"; the label alone at zero. */
export function unreadName(label: string, count: number, one: string, many: string) {
  return count > 0 ? `${label}, ${unreadLabel(count)} ${count === 1 ? one : many}` : label;
}

/** The Avisos link's name, with the notices the member has not opened. */
export const noticesName = (label: string, count: number) =>
  unreadName(label, count, 'não lido', 'não lidos');

/** The bell's name, with the notifications the member has not seen. */
export const bellName = (count: number) => unreadName('Notificações', count, 'nova', 'novas');

const iconButton = cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-9 rounded-full');

/**
 * Top bar of the members area on phones: brand, then search, notices, theme
 * and profile. It wears the landing's header in both themes: space blue
 * (`dark luxe`) under frosted glass, a hairline below and the rocket
 * wordmark. The links are in the MobileTabBar; on wider screens all of this
 * moves to the DesktopSidebar.
 */
export function SiteHeader() {
  const member = createMemo(() => getMember());

  return (
    <header class="dark luxe sticky top-0 z-40 border-b bg-background/90 text-foreground backdrop-blur-md md:hidden">
      <div class="group/bar flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-12">
        <a
          href={String(paths.inicio())}
          class="flex min-w-0 items-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Wordmark
            // Tighter on phones, so the whole name fits beside the buttons from 360px up.
            class="min-w-0 gap-2.5 text-[0.6875rem] tracking-[0.18em] min-[390px]:text-xs min-[390px]:tracking-[0.22em] sm:text-sm sm:tracking-[0.28em]"
            // On phones the open search needs the room: the name steps aside, still read aloud.
            labelClass="truncate max-sm:group-has-[#busca-global:is(:focus,:not(:placeholder-shown))]/bar:sr-only"
          />
        </a>
        <div class="ml-auto flex items-center gap-1">
          <SearchBox />
          <Notices />
          <ThemeToggle />
          <UserMenu member={member()} />
        </div>
      </div>
    </header>
  );
}

/** A search icon that opens into a field; submits to Meus cursos (?busca=). */
function SearchBox() {
  return (
    <form role="search" action={String(paths.cursos())} method="get" class="relative">
      <label for="busca-global" class="sr-only">
        Buscar cursos
      </label>
      <Icon
        icon={Search}
        class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-foreground"
      />
      <input
        id="busca-global"
        name="busca"
        type="search"
        placeholder="Buscar cursos…"
        autocomplete="off"
        class="h-9 w-9 cursor-pointer rounded-full border border-transparent bg-transparent pr-3 pl-9 text-base transition-[width,background-color,border-color] duration-300 outline-none placeholder:text-transparent hover:bg-accent focus:w-44 focus:cursor-text focus:border-input focus:bg-background focus:placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 not-placeholder-shown:w-44 not-placeholder-shown:border-input not-placeholder-shown:bg-background sm:focus:w-60 sm:not-placeholder-shown:w-60 [&::-webkit-search-cancel-button]:hidden"
      />
    </form>
  );
}

/**
 * The bell: the member's notifications and the next live session, in a
 * native popover (light dismiss and Escape for free) pinned under the bar's
 * right edge.
 */
function Notices() {
  const id = createUniqueId();
  const unread = createMemo(() => getUnreadNotifications());

  return (
    <>
      <button
        type="button"
        popovertarget={id}
        class={cn(iconButton, 'relative')}
        title="Notificações e próxima aula ao vivo"
        aria-label={bellName(unread())}
      >
        <Icon icon={Bell} />
        <UnreadBadge count={unread()} class="-top-0.5 -right-0.5" />
      </button>
      <NotificationsPanel id={id} class="top-16 right-4 sm:right-6" />
    </>
  );
}

/**
 * The bell's popover: the next live session and the member's notifications,
 * newest first (see Notices). Opening it marks them seen at the API, which
 * clears the count; the ones that were new keep their tint until it closes.
 */
export function NotificationsPanel(props: { id: string; class: string }) {
  const live = createMemo(() => getNextLive());
  const notifications = createMemo(() => getNotifications());
  const [opened, setOpened] = createSignal(false);

  const onToggle = (event: ToggleEvent) => {
    if (event.newState === 'open') {
      setOpened(true);
      void markNotificationsSeen();
    } else if (opened()) {
      setOpened(false);
      void revalidate(getNotifications.key);
    }
  };
  const close = () => document.getElementById(props.id)?.hidePopover();

  return (
    <div
      id={props.id}
      popover
      onToggle={onToggle}
      class={cn(
        'fixed bottom-auto left-auto m-0 max-h-[calc(100svh-5rem)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border bg-popover p-0 text-popover-foreground shadow-lg',
        props.class,
      )}
    >
      <section class="border-b p-4" aria-labelledby={`${props.id}-live`}>
        <h2
          id={`${props.id}-live`}
          class="flex items-center gap-2 text-xs font-medium text-muted-foreground"
        >
          <span class="relative flex size-2">
            <span class="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60" />
            <span class="relative inline-flex size-2 rounded-full bg-red-500" />
          </span>
          Próximo ao vivo
        </h2>
        <p class="mt-2 leading-snug font-medium">{live().title}</p>
        <p class="mt-1 text-xs text-muted-foreground first-letter:uppercase">
          {formatDateTime(live().startsAt)} · {live().durationMin} min
        </p>
        <a
          href={googleCalendarUrl(live())}
          target="_blank"
          rel="noopener noreferrer"
          class={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-3 w-full')}
        >
          <Icon icon={CalendarPlus} />
          Adicionar à agenda
        </a>
      </section>
      <section class="p-2" aria-labelledby={`${props.id}-notificacoes`}>
        <h2
          id={`${props.id}-notificacoes`}
          class="px-2 pt-2 text-xs font-medium text-muted-foreground"
        >
          Notificações
        </h2>
        <Show
          when={notifications().items.length > 0}
          fallback={
            <p class="px-2 py-3 text-sm text-muted-foreground">Nenhuma notificação por enquanto.</p>
          }
        >
          <ul class="mt-1 flex flex-col">
            <For each={notifications().items}>
              {(item) => (
                <li>
                  <NotificationRow item={item} onOpen={close} />
                </li>
              )}
            </For>
          </ul>
        </Show>
      </section>
    </div>
  );
}

/** One notification: who, what, about what and when; a link when it leads somewhere. */
function NotificationRow(props: { item: MemberNotification; onOpen: () => void }) {
  const body = () => (
    <>
      <Avatar
        name={props.item.actor.name}
        src={props.item.actor.photoUrl}
        class="mt-0.5 size-8 shrink-0"
        fallbackClass="bg-primary/15 text-primary"
      />
      <span class="min-w-0 flex-1">
        <span class={cn('block text-sm leading-snug', !props.item.seen && 'font-semibold')}>
          <Show when={!props.item.seen}>
            <span class="sr-only">Nova: </span>
          </Show>
          {props.item.text}
        </span>
        <Show when={props.item.detail}>
          <span class="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">
            {props.item.detail}
          </span>
        </Show>
        <time datetime={props.item.createdAt} class="mt-1 block text-xs text-muted-foreground">
          {formatAgo(props.item.createdAt)}
        </time>
      </span>
    </>
  );
  const row = () =>
    cn('flex gap-3 rounded-md px-2 py-2.5 text-left', !props.item.seen && 'bg-accent/60');

  return (
    <Show when={props.item.href} fallback={<div class={row()}>{body()}</div>}>
      {(href) => (
        <a
          href={href()}
          // A video's link is a server route that finds its lesson, not a page.
          rel={href().startsWith('/abrir/') ? 'external' : undefined}
          onClick={() => props.onOpen()}
          class={cn(
            row(),
            'outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
          )}
        >
          {body()}
        </a>
      )}
    </Show>
  );
}

function UserMenu(props: { member: Member }) {
  return (
    <DropdownMenu class="ml-1">
      <DropdownMenuTrigger
        aria-label="Menu da conta"
        class="flex rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Avatar
          name={props.member.name}
          src={props.member.avatarUrl}
          class="size-8 rounded-md"
          fallbackClass="rounded-md bg-primary/15 text-primary"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-60">
        <DropdownMenuLabel class="grid font-normal">
          <span class="truncate font-medium">{props.member.name}</span>
          <span class="truncate text-xs text-muted-foreground">{props.member.plan}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem href={String(paths.conta())}>
          <Icon icon={UserRound} />
          Minha conta
        </DropdownMenuItem>
        <DropdownMenuItem href={String(paths.entrar())}>
          <Icon icon={LogOut} />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type PageHeaderProps = {
  title: string;
  description?: JSX.Element;
  actions?: JSX.Element;
};

/** Title block at the top of the members pages that have no billboard. */
export function PageHeader(props: PageHeaderProps) {
  return (
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-1.5">
        <h1 class="text-3xl font-semibold tracking-tight">{props.title}</h1>
        <Show when={props.description}>
          <p class="text-muted-foreground">{props.description}</p>
        </Show>
      </div>
      <Show when={props.actions}>
        <div class="flex shrink-0 flex-wrap gap-2">{props.actions}</div>
      </Show>
    </div>
  );
}
