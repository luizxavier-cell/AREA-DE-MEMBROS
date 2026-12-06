import { Title } from '@solidjs/meta';
import { Match, Show, Switch, createSignal, onSettled } from 'solid-js';
import type { ParentProps } from 'solid-js';
import { ArrowLeft, CircleCheck, LoaderCircle } from 'lucide';

import { AuthLayout } from '../components/auth-layout';
import { CodeField, ResendButton } from '../components/code-field';
import { Button, buttonVariants } from '../components/ui/button';
import { NewPasswordFields, type NewPasswordErrors } from '../components/new-password-fields';
import { Input, Label } from '../components/ui/form';
import { Icon } from '../components/ui/icon';
import {
  CODE_LENGTH,
  CODE_MESSAGES,
  LIMIT_MESSAGE,
  PASSWORD_MAX,
  PASSWORD_MIN,
  newPasswordProblem,
} from '../lib/account';
import { requestPasswordReset, resetPassword } from '../lib/api';
import { platform } from '../lib/config';
import { cn } from '../lib/utils';
import { paths } from '../router';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FormSubmit = SubmitEvent & { currentTarget: HTMLFormElement };

/**
 * Password reset by one-time code: the e-mail, then the code received there
 * together with the new password (the API checks the code only when it
 * sets the password, and uses it up then). Nothing in the e-mail is a
 * clickable link.
 */
export default function RecoverPage() {
  const [step, setStep] = createSignal<'email' | 'codigo' | 'pronto'>('email');
  const [email, setEmail] = createSignal('');

  return (
    <AuthLayout>
      <Title>{`Recuperar senha · ${platform.name}`}</Title>
      <Switch>
        <Match when={step() === 'email'}>
          <EmailStep
            email={email()}
            onSent={(address) => {
              setEmail(address);
              setStep('codigo');
            }}
          />
        </Match>
        <Match when={step() === 'codigo'}>
          <CodeStep
            email={email()}
            onDone={() => setStep('pronto')}
            onChangeEmail={() => setStep('email')}
          />
        </Match>
        <Match when={step() === 'pronto'}>
          <DoneStep />
        </Match>
      </Switch>
    </AuthLayout>
  );
}

function StepHeading(props: ParentProps<{ title: string }>) {
  return (
    <div class="flex flex-col gap-2 text-center">
      <h1 class="text-2xl font-semibold tracking-tight">{props.title}</h1>
      <p class="text-sm text-balance text-muted-foreground">{props.children}</p>
    </div>
  );
}

function SubmitButton(props: ParentProps<{ busy: boolean; busyLabel: string }>) {
  return (
    <Button type="submit" class="w-full" disabled={props.busy}>
      <Show when={props.busy}>
        <Icon icon={LoaderCircle} class="animate-spin" />
      </Show>
      {props.busy ? props.busyLabel : props.children}
    </Button>
  );
}

function BackToSignIn() {
  return (
    <a href={String(paths.entrar())} class={cn(buttonVariants({ variant: 'ghost' }), 'w-full')}>
      <Icon icon={ArrowLeft} />
      Voltar para o login
    </a>
  );
}

function EmailStep(props: { email: string; onSent: (email: string) => void }) {
  const [error, setError] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);

  const submit = async (event: FormSubmit) => {
    event.preventDefault();
    const form = event.currentTarget;
    const address = String(new FormData(form).get('email') ?? '').trim();
    if (!EMAIL_PATTERN.test(address)) {
      setError('Informe um e-mail válido.');
      form.querySelector<HTMLInputElement>('#email')?.focus();
      return;
    }
    setError('');
    setSubmitting(true);
    const sent = await requestPasswordReset(address);
    setSubmitting(false);
    if (sent === 'limite') return setError(LIMIT_MESSAGE);
    props.onSent(address);
  };

  return (
    <form class="flex flex-col gap-6" novalidate onSubmit={submit}>
      <StepHeading title="Esqueceu a senha?">
        Informe o e-mail da sua conta e enviaremos um código de {CODE_LENGTH} dígitos para criar uma
        nova senha.
      </StepHeading>
      <div class="grid gap-2">
        <Label for="email">E-mail</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autocomplete="email"
          placeholder="voce@email.com"
          value={props.email}
          aria-invalid={error() ? 'true' : undefined}
          aria-describedby={error() ? 'email-erro' : undefined}
          required
        />
        <Show when={error()}>
          <p id="email-erro" class="text-sm text-destructive">
            {error()}
          </p>
        </Show>
      </div>
      <SubmitButton busy={submitting()} busyLabel="Enviando…">
        Enviar código
      </SubmitButton>
      <BackToSignIn />
    </form>
  );
}

function CodeStep(props: { email: string; onDone: () => void; onChangeEmail: () => void }) {
  const [code, setCode] = createSignal('');
  const [errors, setErrors] = createSignal<NewPasswordErrors & { code?: string }>({});
  const [notice, setNotice] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);
  let field: HTMLInputElement | undefined;

  onSettled(() => {
    field?.focus();
  });

  const submit = async (event: FormSubmit) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('nova') ?? '');

    if (code().length < CODE_LENGTH) {
      setErrors({ code: `Digite os ${CODE_LENGTH} dígitos do código.` });
      field?.focus();
      return;
    }
    const problem = newPasswordProblem(password, String(data.get('confirmacao') ?? ''));
    if (problem) {
      setErrors({ [problem.field]: problem.message });
      form
        .querySelector<HTMLInputElement>(problem.field === 'password' ? '#nova' : '#confirmacao')
        ?.focus();
      return;
    }

    setErrors({});
    setNotice('');
    setSubmitting(true);
    const result = await resetPassword(code(), password);
    setSubmitting(false);
    if (result === 'feito') return props.onDone();
    if (result === 'senha') {
      setErrors({ password: `Use de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.` });
      form.querySelector<HTMLInputElement>('#nova')?.focus();
      return;
    }
    setErrors({ code: CODE_MESSAGES[result] });
    setCode('');
    field?.focus();
  };

  const resend = async () => {
    setErrors({});
    setCode('');
    const sent = await requestPasswordReset(props.email);
    setNotice(sent === 'limite' ? LIMIT_MESSAGE : 'Enviamos um novo código para o seu e-mail.');
    field?.focus();
  };

  return (
    <form class="flex flex-col gap-6" novalidate onSubmit={submit}>
      <StepHeading title="Crie uma nova senha">
        Se existir uma conta para <span class="font-medium text-foreground">{props.email}</span>,
        você receberá um código de {CODE_LENGTH} dígitos em alguns minutos. Confira também a caixa
        de spam.
      </StepHeading>
      <div class="grid gap-5">
        <CodeField
          ref={field}
          id="codigo"
          value={code()}
          onValueChange={(value) => {
            setCode(value);
            setErrors((current) => ({ ...current, code: undefined }));
          }}
          error={errors().code}
          notice={notice()}
        />
        <NewPasswordFields email={props.email} errors={errors()} />
      </div>
      <SubmitButton busy={submitting()} busyLabel="Salvando…">
        Salvar nova senha
      </SubmitButton>
      <div class="grid gap-2">
        <ResendButton class="w-full" onResend={resend} />
        <Button type="button" variant="ghost" class="w-full" onClick={() => props.onChangeEmail()}>
          Usar outro e-mail
        </Button>
      </div>
    </form>
  );
}

function DoneStep() {
  return (
    <div class="flex flex-col items-center gap-6 text-center">
      <span class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon icon={CircleCheck} class="size-6" />
      </span>
      <div class="space-y-2">
        <h1 class="text-2xl font-semibold tracking-tight">Senha alterada</h1>
        <p class="text-sm text-balance text-muted-foreground">
          Agora é só entrar com o seu e-mail e a nova senha.
        </p>
      </div>
      <a href={String(paths.entrar())} class={cn(buttonVariants(), 'w-full')}>
        Ir para o login
      </a>
    </div>
  );
}
