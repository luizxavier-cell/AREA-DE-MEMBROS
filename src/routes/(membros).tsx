import { revalidate, type RouteDefinition } from '@solidjs/router';
import { Loading, onSettled, type ParentProps } from 'solid-js';

import { DesktopSidebar } from '../components/desktop-sidebar';
import { UnconfirmedEmailBanner } from '../components/email-banner';
import { MobileTabBar } from '../components/mobile-tab-bar';
import { PageSkeleton } from '../components/page-skeleton';
import { SiteFooter } from '../components/site-footer';
import { SiteHeader } from '../components/site-header';
import { getMember, getNotifications, getUnreadNotices, getUnreadNotifications } from '../lib/api';

/** How often the bell's and the Avisos link's counts are read again while the page is in view. */
const COUNTS_EVERY_MS = 60_000;

// Pathless layout for every page of the members area: the (membros) group
// puts them under the top bar and over the footer, both in the landing's
// space blue. The lesson player lives in (aula) with a layout of its own;
// sign-in pages sit outside both.
export const route = {
  preload: () => {
    void getMember();
    void getNotifications();
    void getUnreadNotifications();
    void getUnreadNotices();
  },
} satisfies RouteDefinition;

export default function MembersLayout(props: ParentProps) {
  // The counts are cheap reads: asked again now and then, they bring news
  // the member did not navigate to.
  onSettled(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void revalidate([getUnreadNotifications.key, getUnreadNotices.key]);
    }, COUNTS_EVERY_MS);
    return () => clearInterval(timer);
  });

  return (
    // One pixel taller than Safari's largest viewport, so a short page can
    // still hold the tab bar's scroll position with the toolbar collapsed.
    <div class="flex min-h-[calc(100lvh+1px)] flex-col md:min-h-svh md:pl-18 xl:pl-60">
      <DesktopSidebar />
      <SiteHeader />
      <main class="flex flex-1 flex-col pb-16">
        <UnconfirmedEmailBanner />
        <Loading fallback={<PageSkeleton />}>{props.children}</Loading>
      </main>
      <SiteFooter
        // It reaches under the sidebar, so no strip of page shows between
        // the two once the sidebar folds to its icons. On phones it also
        // clears the floating tab bar.
        class="starry bg-background max-md:pb-[calc(env(safe-area-inset-bottom)+4.5rem)] md:-ml-18 md:pl-18 xl:-ml-60 xl:pl-60"
        contentClass="px-4 sm:px-6 lg:px-12"
      />
      <MobileTabBar />
    </div>
  );
}
