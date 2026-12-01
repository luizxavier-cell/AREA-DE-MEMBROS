import { Title } from '@solidjs/meta';
import { useNavigate, useSearchParams } from '@solidjs/router';
import { Show, createSignal, onSettled } from 'solid-js';
import { LoaderCircle } from 'lucide';

import { AuthLayout } from '../components/auth-layout';
import { Button, buttonVariants } from '../components/ui/button';
import { Checkbox, Input, Label } from '../components/ui/form';
import { Icon } from '../components/ui/icon';
import { PasswordInput } from '../components/ui/password-input';
import { signIn, signOut } from '../lib/api';
import { platform } from '../lib/config';
import { paths } from '../router';

type Errors = { email?: string; password?: string; credentials?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What a Google sign-in that came back without a session says (`?erro=`, see src/routes/entrar-com-google). */
const GOOGLE_ERRORS: Record<string, string> = {
  google: 'Não foi possível entrar com o Google. Tente de novo.',
  'google-cancelado': 'O login com o Google foi cancelado.',
};

export default function SignInPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams<{ erro?: string }>();
  const [errors, setErrors] = createSignal<Errors>({});
  const [submitting, setSubmitting] = createSignal(false);

  // "Sair" links here: whoever opens the sign-in page leaves their session.
  onSettled(() => {
    void signOut();
  });

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('senha') ?? '');

    const found: Errors = {};
    if (!EMAIL_PATTERN.test(email)) found.email = 'Informe um e-mail válido.';
    if (password.length < 6) found.password = 'A senha tem pelo menos 6 caracteres.';
    setErrors(found);

    if (found.email || found.password) {
      // Move focus to the first field with a problem.
      form.querySelector<HTMLInputElement>(found.email ? '#email' : '#senha')?.focus();
      return;
    }

    // E-mail and password are all it takes: no e-mail confirmation step.
    setSubmitting(true);
    const signedIn = await signIn(email, password);
    setSubmitting(false);
    if (!signedIn) {
      setErrors({ credentials: 'E-mail ou senha incorretos.' });
      form.querySelector<HTMLInputElement>('#senha')?.focus();
      return;
    }
    navigate(String(paths.inicio()), { replace: true });
  };

  return (
    <AuthLayout>
      <Title>{`Entrar · ${platform.name}`}</Title>
      <form class="flex flex-col gap-6" novalidate onSubmit={submit}>
        <div class="flex flex-col gap-2 text-center">
          <h1 class="text-2xl font-semibold tracking-tight">Entre na sua conta</h1>
          <p class="text-sm text-balance text-muted-foreground">
            Use o e-mail cadastrado na compra para acessar a área de membros.
          </p>
        </div>

        <div class="grid gap-5">
          <div class="grid gap-2">
            <Label for="email">E-mail</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autocomplete="email"
              placeholder="voce@email.com"
              aria-invalid={errors().email ? 'true' : undefined}
              aria-describedby={errors().email ? 'email-erro' : undefined}
              required
            />
            <Show when={errors().email}>
              <p id="email-erro" class="text-sm text-destructive">
                {errors().email}
              </p>
            </Show>
          </div>

          <div class="grid gap-2">
            <div class="flex items-center">
              <Label for="senha">Senha</Label>
              <a
                href={String(paths['recuperar-senha']())}
                class="ml-auto text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Esqueceu a senha?
              </a>
            </div>
            <PasswordInput
              id="senha"
              name="senha"
              autocomplete="current-password"
              aria-invalid={errors().password ? 'true' : undefined}
              aria-describedby={errors().password ? 'senha-erro' : undefined}
              required
            />
            <Show when={errors().password}>
              <p id="senha-erro" class="text-sm text-destructive">
                {errors().password}
              </p>
            </Show>
          </div>

          <div class="flex items-center gap-2">
            <Checkbox id="lembrar" name="lembrar" checked />
            <Label for="lembrar" class="font-normal">
              Manter conectado neste dispositivo
            </Label>
          </div>

          <Show when={errors().credentials ?? GOOGLE_ERRORS[searchParams.erro ?? '']}>
            {(message) => (
              <p role="alert" class="text-sm text-destructive">
                {message()}
              </p>
            )}
          </Show>

          <Button type="submit" class="w-full" disabled={submitting()}>
            <Show when={submitting()}>
              <Icon icon={LoaderCircle} class="animate-spin" />
            </Show>
            {submitting() ? 'Entrando…' : 'Entrar'}
          </Button>

          <div class="flex items-center gap-3 text-sm text-muted-foreground">
            <span class="h-px flex-1 bg-border" />
            ou
            <span class="h-px flex-1 bg-border" />
          </div>

          {/* A server route, not a page: rel="external" makes it a full navigation. */}
          <a
            href="/entrar-com-google"
            rel="external"
            class={buttonVariants({ variant: 'outline', class: 'w-full' })}
          >
            <GoogleLogo />
            Entrar com Google
          </a>
        </div>

        <p class="text-center text-sm text-muted-foreground">
          Ainda não é membro?{' '}
          <a href="#" class="font-medium text-foreground underline underline-offset-4">
            Conheça os planos
          </a>
        </p>
      </form>
    </AuthLayout>
  );
}

/** Google's "G", in its own colors (Google's sign-in branding asks for it as is). */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" class="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.49 12c0-.73.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}
