import {
  Loading,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onSettled,
  type ParentProps,
} from 'solid-js';
import { revalidate } from '@solidjs/router';
import { Check, CircleCheck, Copy, LoaderCircle, LockOpen, QrCode } from 'lucide';

import {
  getCourse,
  getCourses,
  getLessonVideoUrl,
  getOffer,
  getProgress,
  readPixPayment,
  startPixPayment,
} from '../lib/api';
import { platform } from '../lib/config';
import type { HubMentor, PixCharge, PixStart, PixStatus } from '../lib/types';
import { cn, formatPrice } from '../lib/utils';
import { Button, buttonVariants } from './ui/button';
import { Dialog } from './ui/dialog';
import { Icon } from './ui/icon';
import { Avatar } from './ui/misc';

// The way into the locked courses: lifetime access to all of them, paid
// once by Pix (src/lib/checkout.ts). The checkout is a dialog over the page,
// as the creator's own site has it: the channel's brand on top, then what
// the access gives and costs, then the Pix, made as the dialog opens. It
// asks how the Pix stands every few seconds, and at once when the member
// comes back from the bank's app. Paid, it says so, and the courses open
// as it closes: refreshed while it is open, the page behind it would drop
// it with the locked course it was opened from.

/** How often the checkout asks whether the Pix was paid, while the page is in view. */
export const PIX_CHECK_EVERY_MS = 4_000;

/**
 * The Pix being paid, kept in this tab: closing the checkout, opening it
 * again or reloading the page shows the same Pix, instead of ordering
 * another one the member then has to tell apart.
 */
const HELD_PIX = 'pix-pendente';

function heldPix(): PixCharge | null {
  try {
    const raw = sessionStorage.getItem(HELD_PIX);
    return raw ? (JSON.parse(raw) as PixCharge) : null;
  } catch {
    return null;
  }
}

/** Keeps the Pix being paid in this tab; null forgets it. */
export function holdPix(charge: PixCharge | null) {
  try {
    if (charge) sessionStorage.setItem(HELD_PIX, JSON.stringify(charge));
    else sessionStorage.removeItem(HELD_PIX);
  } catch {
    // No storage (a private window that refuses it): the next checkout makes a new Pix.
  }
}

type UnlockButtonProps = ParentProps<{
  /** The button's classes; a default button by default. */
  class?: string;
  /** Where "Começar a assistir" leads once paid; without it, the checkout just closes. */
  next?: string;
}>;

/** "Desbloquear acesso": opens the checkout. */
export function UnlockButton(props: UnlockButtonProps) {
  const [open, setOpen] = createSignal(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        class={props.class ?? buttonVariants()}
        onClick={() => setOpen(true)}
      >
        {props.children ?? (
          <>
            <Icon icon={LockOpen} />
            Desbloquear acesso
          </>
        )}
      </button>
      <UnlockDialog open={open()} onOpenChange={setOpen} next={props.next} />
    </>
  );
}

/** The line under "Desbloquear acesso": what it gives and what it costs. */
export function OfferNote(props: { class?: string }) {
  const offer = createMemo(() => getOffer());
  return (
    <p class={cn('text-sm text-muted-foreground', props.class)}>
      <Show when={offer()} fallback="Acesso vitalício a todos os cursos, em um único pagamento.">
        {(found) => (
          <>
            Acesso vitalício a todos os cursos por{' '}
            <span class="font-semibold text-foreground">{formatPrice(found().priceCents)}</span>, em
            um único pagamento.
          </>
        )}
      </Show>
    </p>
  );
}

type UnlockDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where "Começar a assistir" leads once paid; without it, the checkout just closes. */
  next?: string;
};

/** The checkout: the offer and the Pix that pays it, in a dialog. */
export function UnlockDialog(props: UnlockDialogProps) {
  let paid = false;
  const change = (open: boolean) => {
    if (!open && paid) {
      paid = false;
      // A lesson whose preview was playing is signed whole now.
      void revalidate([getCourses.key, getCourse.key, getProgress.key, getLessonVideoUrl.key]);
    }
    props.onOpenChange(open);
  };

  return (
    <Dialog open={props.open} onOpenChange={change} title="Desbloquear todos os cursos">
      <Loading fallback={<Waiting class="h-72">Carregando…</Waiting>}>
        <Checkout next={props.next} onPaid={() => (paid = true)} onDone={() => change(false)} />
      </Loading>
    </Dialog>
  );
}

/**
 * Where the checkout stands: making the Pix, waiting for it to be paid,
 * paid, or with no Pix to pay: the API made none (`falhou`), the creator
 * cannot be paid by Pix yet (`indisponivel`), or it expired. Only
 * `indisponivel` offers no new try: until the creator registers a Pix key,
 * the API refuses every Pix it is asked for.
 */
type Step = 'gerando' | 'aguardando' | 'pago' | 'falhou' | 'indisponivel' | 'expirou';

function Checkout(props: { next?: string; onPaid: () => void; onDone: () => void }) {
  const offer = createMemo(() => getOffer());
  const courses = createMemo(() => getCourses());
  const [step, setStep] = createSignal<Step>('gerando');
  const [charge, setCharge] = createSignal<PixCharge | null>(null);

  // The same, as plain values: signal reads lag their writes until the next
  // microtask, and the steps below read what they just wrote.
  let current: PixCharge | null = null;
  let now: Step = 'gerando';
  let alive = true;
  let reading = false;
  const go = (next: Step) => {
    now = next;
    setStep(next);
  };

  async function make() {
    go('gerando');
    let made: PixStart = null;
    try {
      made = await startPixPayment();
    } catch {
      made = null;
    }
    if (!alive) return;
    if (!made) return go('falhou');
    if (made === 'indisponivel') return go('indisponivel');
    current = made;
    holdPix(made);
    setCharge(made);
    go('aguardando');
  }

  /** Asks how the Pix stands. A kept one found expired is replaced without a word. */
  async function check(kept = false) {
    if (!current || reading || now !== 'aguardando') return;
    reading = true;
    let status: PixStatus | null = null;
    try {
      status = await readPixPayment(current.code);
    } catch {
      status = null;
    } finally {
      reading = false;
    }
    if (!alive) return;
    if (status === 'pago') {
      holdPix(null);
      props.onPaid();
      go('pago');
    } else if (status === 'expirado') {
      holdPix(null);
      if (kept) void make();
      else go('expirou');
    }
  }

  onSettled(() => {
    const kept = heldPix();
    if (kept) {
      current = kept;
      setCharge(kept);
      go('aguardando');
      void check(true);
    } else {
      void make();
    }

    const nudge = () => {
      if (document.visibilityState === 'visible') void check();
    };
    const timer = setInterval(nudge, PIX_CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', nudge);
    window.addEventListener('focus', nudge);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', nudge);
      window.removeEventListener('focus', nudge);
    };
  });

  const creator = (): HubMentor => offer()?.creator ?? { name: platform.creator.name, bio: '' };
  const price = () => charge()?.totalCents ?? offer()?.priceCents;
  const lockedCount = () => courses().filter((course) => course.access === 'bloqueado').length;

  return (
    <>
      <BrandHeader creator={creator()} bannerUrl={offer()?.bannerUrl} />
      <div class="px-4 pb-5 sm:px-6 sm:pb-6">
        <Show
          when={step() === 'pago'}
          fallback={
            <>
              <h2 class="mt-5 text-xl font-semibold tracking-tight">Acesso vitalício</h2>
              <p class="mt-1 text-sm text-muted-foreground">
                Desbloqueie todos os cursos com um único pagamento.
              </p>
              <p class="mt-4 flex flex-wrap items-baseline gap-x-2">
                <Show when={price()}>
                  {(cents) => (
                    <span class="text-3xl font-bold tracking-tight tabular-nums">
                      {formatPrice(cents())}
                    </span>
                  )}
                </Show>
                <span class="text-sm text-muted-foreground">pagamento único</span>
              </p>
              <ul class="mt-4 flex flex-col gap-2 text-sm">
                <Benefit>
                  {lockedCount() > 1
                    ? `Os ${lockedCount()} cursos, com todas as aulas`
                    : 'Todos os cursos, com todas as aulas'}
                </Benefit>
                <Benefit>Sem mensalidade e sem renovação</Benefit>
                <Benefit>Liberado assim que o Pix for pago</Benefit>
              </ul>

              <h3 class="mt-6 text-base font-semibold">Pague com Pix</h3>
              <div class="mt-3">
                <Switch>
                  <Match when={step() === 'gerando'}>
                    <Waiting class="h-12 md:h-[19rem]">Gerando o Pix…</Waiting>
                  </Match>
                  <Match when={step() === 'aguardando' && charge()}>
                    {(pix) => <PixPayment charge={pix()} />}
                  </Match>
                  <Match when={step() === 'falhou'}>
                    <NoPix
                      text="Não foi possível gerar o Pix."
                      action="Tentar de novo"
                      onAction={make}
                    />
                  </Match>
                  <Match when={step() === 'indisponivel'}>
                    <NoPix
                      text="O pagamento por Pix ainda não está disponível."
                      hint="Volte mais tarde para desbloquear os cursos."
                      action="Entendi"
                      onAction={() => props.onDone()}
                    />
                  </Match>
                  <Match when={step() === 'expirou'}>
                    <NoPix text="Este Pix expirou." action="Gerar novo Pix" onAction={make} />
                  </Match>
                </Switch>
              </div>
            </>
          }
        >
          <Paid next={props.next} onDone={props.onDone} />
        </Show>
      </div>
    </>
  );
}

/** The channel's banner, with the creator's photo and name over its foot. */
function BrandHeader(props: { creator: HubMentor; bannerUrl?: string }) {
  return (
    <div>
      <div class="relative h-20 overflow-hidden bg-brand sm:h-28">
        <Show when={props.bannerUrl} fallback={<div class="starry absolute inset-0" />}>
          {(src) => <img src={src()} alt="" class="size-full object-cover" />}
        </Show>
      </div>
      <div class="flex items-end gap-3 px-4 sm:px-6">
        <div class="-mt-10 shrink-0 rounded-full bg-popover p-1 sm:-mt-12">
          <Avatar
            name={props.creator.name}
            src={props.creator.photoUrl}
            class="size-20 sm:size-24"
            fallbackClass="text-xl"
          />
        </div>
        <div class="min-w-0 pb-1">
          <p class="truncate font-semibold">{props.creator.name}</p>
          <p class="truncate text-sm text-muted-foreground">{platform.name}</p>
        </div>
      </div>
    </div>
  );
}

function Benefit(props: ParentProps) {
  return (
    <li class="flex items-start gap-2">
      <Icon icon={Check} class="mt-0.5 text-success" strokeWidth={2.5} />
      <span>{props.children}</span>
    </li>
  );
}

/** A wait, said with a spinner. */
function Waiting(props: ParentProps<{ class?: string }>) {
  return (
    <p
      role="status"
      class={cn(
        'flex items-center justify-center gap-2 text-sm text-muted-foreground',
        props.class,
      )}
    >
      <Icon icon={LoaderCircle} class="animate-spin" />
      {props.children}
    </p>
  );
}

/** No Pix to pay: why, what to do (`hint`), and the way on. */
function NoPix(props: { text: string; hint?: string; action: string; onAction: () => void }) {
  return (
    <div class="flex flex-col items-center gap-3 py-4 text-center">
      <div role="alert" class="flex flex-col gap-1 text-sm">
        <p class="font-medium">{props.text}</p>
        <Show when={props.hint}>
          <p class="text-muted-foreground">{props.hint}</p>
        </Show>
      </div>
      <Button variant="outline" onClick={() => props.onAction()}>
        {props.action}
      </Button>
    </div>
  );
}

/**
 * Copies the text: through the clipboard, or, where the page may not use
 * it, by selecting the field and copying the selection.
 */
async function copyText(text: string, field: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    field.focus();
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

const QR_ID = 'pix-qr-code';

/**
 * The Pix: the code to copy and its QR code. On a phone the code comes
 * first, as the member pays in the bank's app on the same phone, and the QR
 * code waits behind a button; on a larger screen the QR code leads, for the
 * phone's camera.
 */
export function PixPayment(props: { charge: PixCharge }) {
  let field!: HTMLInputElement;
  const [copied, setCopied] = createSignal(false);
  const [qrOpen, setQrOpen] = createSignal(false);
  let reset: ReturnType<typeof setTimeout> | undefined;

  const copy = async () => {
    if (!(await copyText(props.charge.copyPaste, field))) return;
    setCopied(true);
    clearTimeout(reset);
    reset = setTimeout(() => setCopied(false), 2_000);
  };
  onSettled(() => () => clearTimeout(reset));

  return (
    <div class="flex flex-col items-center gap-3">
      <p class="text-center text-sm text-muted-foreground">
        <span class="md:hidden">
          Copie o código e cole no app do seu banco, em Pix Copia e Cola.
        </span>
        <span class="max-md:hidden">
          Escaneie o QR code com o app do seu banco ou copie o código.
        </span>
      </p>
      <img
        id={QR_ID}
        src={props.charge.qrImage}
        alt="QR code do Pix"
        class={cn(
          'size-52 rounded-xl border bg-white p-3 max-md:order-last md:block',
          qrOpen() ? 'block' : 'hidden',
        )}
      />
      <div class="flex w-full items-center gap-2 rounded-full border border-input p-1 pl-4">
        <input
          ref={field}
          readonly
          value={props.charge.copyPaste}
          aria-label="Pix Copia e Cola"
          class="min-w-0 flex-1 truncate bg-transparent text-base outline-none pointer-fine:text-sm"
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button class="rounded-full" onClick={() => void copy()}>
          <Icon icon={copied() ? Check : Copy} />
          {copied() ? 'Copiado!' : 'Copiar código'}
        </Button>
      </div>
      <p role="status" class="sr-only">
        {copied() ? 'Código do Pix copiado.' : ''}
      </p>
      <Waiting>Aguardando seu pagamento</Waiting>
      <Button
        variant="ghost"
        class="md:hidden"
        aria-expanded={qrOpen() ? 'true' : 'false'}
        aria-controls={QR_ID}
        onClick={() => setQrOpen((open) => !open)}
      >
        <Icon icon={QrCode} />
        {qrOpen() ? 'Ocultar QR code' : 'Mostrar QR code'}
      </Button>
    </div>
  );
}

/** Paid: the courses are open. The focus moves to the way into them. */
function Paid(props: { next?: string; onDone: () => void }) {
  let action: HTMLElement | undefined;
  onSettled(() => action?.focus());
  const actionClass = cn(buttonVariants(), 'mt-6 h-11 w-full');

  return (
    <>
      <div role="status" class="mt-6 flex flex-col items-center gap-2 text-center">
        <Icon icon={CircleCheck} class="size-10 text-success" />
        <h2 class="mt-1 text-xl font-semibold tracking-tight">Acesso liberado!</h2>
        <p class="text-sm text-muted-foreground">
          Todos os cursos já estão abertos para você. Bons estudos!
        </p>
      </div>
      <Show
        when={props.next}
        fallback={
          <button
            ref={(element) => (action = element)}
            type="button"
            class={actionClass}
            onClick={() => props.onDone()}
          >
            Começar a assistir
          </button>
        }
      >
        {(href) => (
          <a
            ref={(element) => (action = element)}
            href={href()}
            class={actionClass}
            onClick={() => props.onDone()}
          >
            Começar a assistir
          </a>
        )}
      </Show>
    </>
  );
}
