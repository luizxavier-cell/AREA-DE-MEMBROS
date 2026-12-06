import { Show, onSettled, type ParentProps } from 'solid-js';
import { X } from 'lucide';

import { cn } from '../../lib/utils';
import { Icon } from './icon';

// A modal dialog, centred at every width, on the platform's <dialog>:
// showModal() puts it in the top layer and makes the page behind it inert,
// so the focus stays inside it. Only mounted while open, so the server never
// renders it. Escape, the overlay and the close button close it; page scroll
// is locked while it is open, and the focus goes back where it was. The
// content scrolls inside the box, so the close button stays in view and a
// scrollbar keeps to the rounded corners.

type DialogProps = ParentProps<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Accessible name of the dialog. */
  title: string;
  class?: string;
}>;

export function Dialog(props: DialogProps) {
  return (
    <Show when={props.open}>
      <DialogPanel {...props} />
    </Show>
  );
}

function DialogPanel(props: DialogProps) {
  let dialog!: HTMLDialogElement;
  let content!: HTMLDivElement;
  let leaving = false;
  const close = () => {
    if (!leaving) props.onOpenChange(false);
  };

  onSettled(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    dialog.showModal();
    // The content takes the focus, not its first button, so the dialog's name is read first.
    content.focus();
    return () => {
      leaving = true;
      dialog.close();
      root.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  });

  return (
    <dialog
      ref={dialog}
      aria-label={props.title}
      data-slot="dialog"
      // Escape closes it through the owner of `open`, as every other way does.
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        close();
      }}
      // Closed by the browser all the same (a phone's back gesture): the owner follows.
      onClose={close}
      // The content fills the box, so a click on the <dialog> itself is on the overlay.
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      class={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] animate-in overflow-hidden rounded-2xl border bg-popover p-0 text-popover-foreground shadow-[0_20px_60px_rgba(0,0,0,0.25)] outline-none fade-in-0 zoom-in-95 backdrop:bg-black/50 motion-reduce:animate-none',
        props.class,
      )}
    >
      <div
        ref={content}
        tabindex={-1}
        data-slot="dialog-content"
        class="max-h-[calc(100dvh-2rem-2px)] overflow-y-auto overscroll-contain outline-none [scrollbar-width:thin]"
      >
        {props.children}
      </div>
      <button
        type="button"
        class="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full bg-black/45 text-white transition-colors outline-none hover:bg-black/60 focus-visible:ring-[3px] focus-visible:ring-ring"
        onClick={close}
      >
        <Icon icon={X} class="size-5" />
        <span class="sr-only">Fechar</span>
      </button>
    </dialog>
  );
}
