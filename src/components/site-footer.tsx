import type { JSX } from '@solidjs/web';

import { platform } from '../lib/config';
import { cn } from '../lib/utils';
import { Wordmark } from './wordmark';

type SiteFooterProps = {
  /** The footer itself: its background and room below. */
  class?: string;
  /** The content's width and gutters, to line up with the page above. */
  contentClass?: string;
  /** Text under the brand row, such as the landing's disclaimer. */
  children?: JSX.Element;
};

/**
 * The foot of the landing page and of the members area: the wordmark and the
 * support address. Always in the landing's space blue (`dark luxe`), in both
 * of the platform's themes.
 */
export function SiteFooter(props: SiteFooterProps) {
  return (
    <footer class={cn('dark luxe border-t text-foreground', props.class)}>
      <div
        class={cn('flex flex-col gap-5 py-12 text-sm text-muted-foreground', props.contentClass)}
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Wordmark />
          <a
            href={`mailto:${platform.supportEmail}`}
            class="w-fit rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {platform.supportEmail}
          </a>
        </div>
        {props.children}
      </div>
    </footer>
  );
}
