import { platform } from '../lib/config';
import { cn } from '../lib/utils';
import { Rocket } from './space';

/**
 * The brand: the platform's name in wide capitals behind the rocket. The same
 * mark heads the landing page and the platform's chrome. `labelClass` styles
 * the name alone (to truncate it or fold it away in the collapsed sidebar).
 */
export function Wordmark(props: { class?: string; labelClass?: string }) {
  return (
    <span
      class={cn(
        'flex items-center gap-3 text-sm font-semibold tracking-[0.28em] text-foreground uppercase',
        props.class,
      )}
    >
      <Rocket class="w-8 shrink-0" />
      <span class={props.labelClass}>{platform.name}</span>
    </span>
  );
}
