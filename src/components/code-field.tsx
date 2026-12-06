import { Show, createSignal, onSettled, untrack } from 'solid-js';

import { CODE_LENGTH, RESEND_COOLDOWN_SEC } from '../lib/account';
import { Button } from './ui/button';
import { Label } from './ui/form';
import { OtpInput } from './ui/otp-input';

type CodeFieldProps = {
  ref?: HTMLInputElement | ((el: HTMLInputElement) => void);
  /** The field's id; its error and notice lines take it as a prefix. */
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Why the code was refused, under the field. */
  error?: string;
  /** What happened to the code (a new one was sent), read out politely. */
  notice?: string;
};

/**
 * The one-time code the API e-mails (CODE_LENGTH digits), with the line
 * that says what is wrong with it and the one that says a new one is on its
 * way. Every flow that e-mails a code asks for it here.
 */
export function CodeField(props: CodeFieldProps) {
  return (
    <div class="grid gap-2">
      <Label for={props.id}>Código de verificação</Label>
      <OtpInput
        ref={props.ref}
        id={props.id}
        name={props.id}
        length={CODE_LENGTH}
        value={props.value}
        onValueChange={props.onValueChange}
        aria-invalid={props.error ? 'true' : undefined}
        aria-describedby={props.error ? `${props.id}-erro` : undefined}
        required
      />
      <Show when={props.error}>
        <p id={`${props.id}-erro`} class="text-sm text-destructive">
          {props.error}
        </p>
      </Show>
      <p role="status" class="text-sm text-muted-foreground empty:hidden">
        {props.notice}
      </p>
    </div>
  );
}

/**
 * "Reenviar código", held back as long as the API holds a new code back
 * (RESEND_COOLDOWN_SEC): a code was just sent when it shows up, and each
 * press starts the wait over.
 */
export function ResendButton(props: {
  onResend: () => unknown;
  class?: string;
  /** Seconds before the first resend; RESEND_COOLDOWN_SEC unless set. */
  wait?: number;
}) {
  const [left, setLeft] = createSignal(untrack(() => props.wait ?? RESEND_COOLDOWN_SEC));

  onSettled(() => {
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  });

  const resend = () => {
    setLeft(RESEND_COOLDOWN_SEC);
    void props.onResend();
  };

  return (
    <Button
      type="button"
      variant="ghost"
      class={props.class}
      disabled={left() > 0}
      onClick={resend}
    >
      {left() > 0 ? `Reenviar código em ${left()}s` : 'Reenviar código'}
    </Button>
  );
}
