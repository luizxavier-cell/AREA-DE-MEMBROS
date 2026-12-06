import { For, Show, createMemo, createSignal, createUniqueId, onSettled } from 'solid-js';
import { Bell, LogOut, Moon, Search, Sun, UserRound } from 'lucide';

import { getMember, getUnreadNotices, getUnreadNotifications } from '../lib/api';
import { toggleTheme } from '../lib/theme';
import { paths } from '../router';
import { NotificationsPanel, UnreadBadge, bellName, navLinks, noticesName } from './site-header';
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

const row =
  'flex h-12 w-full items-center gap-4 rounded-lg px-3 text-left text-[0.9375rem] text-foreground/80 transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50';
const label = 'desktop-rail-label min-w-0 flex-1 truncate';
const icon = 'size-6';

/**
 * The members area's navigation on wider screens: open at the top of the page,
 * down to its icons once the page scrolls, and open again under the mouse.
 * Everything but the scroll is CSS, in the `desktop-rail` utility. It wears
 * the landing's look in both themes: space blue (`dark luxe`) with still
 * stars, the rocket wordmark, and the page you are on lit in ice cyan.
 */
export function DesktopSidebar() {
  const [scrolled, setScrolled] = createSignal(false);
  const unreadNotices = createMemo(() => getUnreadNotices());

  onSettled(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  });

  return (
    <aside
      aria-label="Barra lateral"
      data-docked={scrolled() ? undefined : ''}
      class="dark luxe starry desktop-rail fixed inset-y-0 left-0 z-40 hidden flex-col border-r bg-background px-3 py-4 text-foreground md:flex"
    >
      <a
        href={String(paths.inicio())}
        class="flex h-12 items-center rounded-lg px-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Wordmark class="min-w-0 flex-1" labelClass={label} />
      </a>

      <div class="my-auto flex flex-col gap-1">
        <nav aria-label="Principal" class="flex flex-col gap-1">
          <For each={navLinks()}>
            {(link) => (
              <a
                href={link.href}
                aria-label={link.unread ? noticesName(link.label, unreadNotices()) : undefined}
                class={`${row} data-active:font-semibold data-active:text-foreground data-active:[&_svg]:stroke-[2.5] data-active:[&_svg]:text-primary`}
              >
                <span class="relative shrink-0">
                  <Icon icon={link.icon} class={icon} />
                  <Show when={link.unread}>
                    <UnreadBadge count={unreadNotices()} class="-top-1.5 -right-2" />
                  </Show>
                </span>
                <span class={label}>{link.label}</span>
              </a>
            )}
          </For>
        </nav>
        <SidebarSearch />
        <SidebarNotices />
        <button type="button" class={row} onClick={toggleTheme}>
          {/* The page's theme, not this always-dark bar's (see `theme-dark` in app.css). */}
          <Icon icon={Moon} class={`${icon} theme-dark:hidden`} />
          <Icon icon={Sun} class={`${icon} hidden theme-dark:block`} />
          <span class={`${label} theme-dark:hidden`}>Tema escuro</span>
          <span class={`${label} hidden theme-dark:inline`}>Tema claro</span>
        </button>
        <SidebarProfile />
      </div>
    </aside>
  );
}

/** Same search as the top bar's: submits to Meus cursos (?busca=). */
function SidebarSearch() {
  const id = createUniqueId();
  return (
    <form role="search" action={String(paths.cursos())} method="get">
      <label for={id} class={`${row} cursor-text`}>
        <Icon icon={Search} class={icon} />
        <span class="sr-only">Buscar cursos</span>
        <input
          id={id}
          name="busca"
          type="search"
          placeholder="Buscar"
          autocomplete="off"
          class="desktop-rail-label w-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-foreground/80 pointer-fine:text-[0.9375rem] [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
    </form>
  );
}

function SidebarNotices() {
  const id = createUniqueId();
  const unread = createMemo(() => getUnreadNotifications());

  return (
    <>
      <button type="button" popovertarget={id} aria-label={bellName(unread())} class={row}>
        <span class="relative shrink-0">
          <Icon icon={Bell} class={icon} />
          <UnreadBadge count={unread()} class="-top-1.5 -right-2" />
        </span>
        <span class={label}>Notificações</span>
      </button>
      <NotificationsPanel id={id} class="top-1/2 left-62 -translate-y-1/2" />
    </>
  );
}

function SidebarProfile() {
  const member = createMemo(() => getMember());

  return (
    <DropdownMenu>
      {/* The name starts with the visible text, so voice control finds the
          button by what it shows (WCAG 2.5.3, label in name). */}
      <DropdownMenuTrigger aria-label={`@${member().username}, menu da conta`} class={row}>
        <Avatar
          name={member().username}
          src={member().avatarUrl}
          class="size-6"
          fallbackClass="bg-primary/15 text-[0.625rem] text-primary"
        />
        <span class={label}>@{member().username}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" class="w-60">
        <DropdownMenuLabel class="grid font-normal">
          <span class="truncate font-medium">@{member().username}</span>
          <span class="truncate text-xs text-muted-foreground">{member().email}</span>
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
