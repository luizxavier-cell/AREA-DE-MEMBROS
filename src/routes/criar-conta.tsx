import { Title } from '@solidjs/meta';
import { useNavigate } from '@solidjs/router';
import { Show, createSignal } from 'solid-js';
import { LoaderCircle } from 'lucide';

import { AuthLayout } from '../components/auth-layout';
import { GoogleButton } from '../components/google-button';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/form';
import { Icon } from '../components/ui/icon';
import { PasswordInput } from '../components/ui/password-input';
import { UsernameField } from '../components/username-field';
import { signUp } from '../lib/api';
import { platform } from '../lib/config';
import { usernameProblem } from '../lib/username';
import { paths } from '../router';

type Errors = {
  email?: string;
  username?: string;
  password?: string;
  confirmation?: string;
  /** About no one field. */
  form?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The API's bounds for a password (BCrypt reads no more than 72 bytes). */
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

/** The fields in the order they are on the page, for focusing the first one with a problem. */
const FIELDS: [keyof Errors, string][] = [
  ['email', '#email'],
  ['username', '#usuario'],
  ['password', '#senha'],
  ['confirmation', '#confirmacao'],
];

/**
 * Opens an account on the channel with an e-mail, a username and a
 * password, and goes on to the members area signed in: no e-mail
 * confirmation step. Google opens one too (the same link as on the sign-in
 * page), and then the member makes their username.
 */
export default function SignUpPage() {
  const navigate = useNavigate();
  const [errors, setErrors] = createSignal<Errors>({});
  const [submitting, setSubmitting] = createSignal(false);

  const show = (form: HTMLFormElement, found: Errors) => {
    setErrors(found);
    const first = FIELDS.find(([field]) => found[field]);
    if (first) form.querySelector<HTMLInputElement>(first[1])?.focus();
  };

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const username = String(data.get('usuario') ?? '').trim();
    const password = String(data.get('senha') ?? '');
    const confirmation = String(data.get('confirmacao') ?? '');

    const found: Errors = {};
    if (!EMAIL_PATTERN.test(email)) found.email = 'Informe um e-mail válido.';
    const nameProblem = usernameProblem(username);
    if (nameProblem) found.username = nameProblem;
    if (password.length < PASSWORD_MIN) {
      found.password = `Use pelo menos ${PASSWORD_MIN} caracteres.`;
    } else if (password.length > PASSWORD_MAX) {
      found.password = `Use no máximo ${PASSWORD_MAX} caracteres.`;
    } else if (password !== confirmation) {
      found.confirmation = 'As senhas não conferem.';
    }
    if (Object.keys(found).length > 0) {
      show(form, found);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const refused = await signUp(email, username, password);
    setSubmitting(false);
    if (!refused) {
      navigate(String(paths.inicio()), { replace: true });
      return;
    }
    show(form, {
      email:
        refused.email === 'em-uso'
          ? 'Já existe uma conta com esse e-mail. Entre com ela ou recupere a senha.'
          : refused.email && 'Informe um e-mail válido.',
      username:
        refused.username === 'em-uso'
          ? 'Esse nome de usuário já está em uso. Escolha outro.'
          : refused.username && 'Esse nome de usuário não pode ser usado. Escolha outro.',
      password: refused.password && `Use de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.`,
      form:
        refused.form === 'limite'
          ? 'Muitas tentativas seguidas. Tente de novo em alguns minutos.'
          : refused.form && 'Não foi possível criar a conta agora. Tente de novo.',
    });
  };

  /** Typing in a field drops its message. */
  const clear = (field: keyof Errors) => {
    if (errors()[field]) setErrors({ ...errors(), [field]: undefined });
  };

  return (
    <AuthLayout>
      <Title>{`Criar conta · ${platform.name}`}</Title>
      <form class="flex flex-col gap-6" novalidate onSubmit={submit}>
        <div class="flex flex-col gap-2 text-center">
          <h1 class="text-2xl font-semibold tracking-tight">Crie sua conta</h1>
          <p class="text-sm text-balance text-muted-foreground">
            {`Para entrar na área de membros de ${platform.creator.name}, no computador ou no celular.`}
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
              onInput={() => clear('email')}
              required
            />
            <Show when={errors().email}>
              <p id="email-erro" class="text-sm text-destructive">
                {errors().email}
              </p>
            </Show>
          </div>

          <UsernameField problem={errors().username} onEdit={() => clear('username')} />

          <div class="grid gap-2">
            <Label for="senha">Senha</Label>
            <PasswordInput
              id="senha"
              name="senha"
              autocomplete="new-password"
              maxlength={PASSWORD_MAX}
              aria-invalid={errors().password ? 'true' : undefined}
              aria-describedby={errors().password ? 'senha-erro senha-dica' : 'senha-dica'}
              onInput={() => clear('password')}
              required
            />
            <Show when={errors().password}>
              <p id="senha-erro" class="text-sm text-destructive">
                {errors().password}
              </p>
            </Show>
            <p id="senha-dica" class="text-sm text-muted-foreground">
              {`Pelo menos ${PASSWORD_MIN} caracteres.`}
            </p>
          </div>

          <div class="grid gap-2">
            <Label for="confirmacao">Confirmar senha</Label>
            <PasswordInput
              id="confirmacao"
              name="confirmacao"
              autocomplete="new-password"
              maxlength={PASSWORD_MAX}
              aria-invalid={errors().confirmation ? 'true' : undefined}
              aria-describedby={errors().confirmation ? 'confirmacao-erro' : undefined}
              onInput={() => clear('confirmation')}
              required
            />
            <Show when={errors().confirmation}>
              <p id="confirmacao-erro" class="text-sm text-destructive">
                {errors().confirmation}
              </p>
            </Show>
          </div>

          <Show when={errors().form}>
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
            {submitting() ? 'Criando conta…' : 'Criar conta'}
          </Button>

          <div class="flex items-center gap-3 text-sm text-muted-foreground">
            <span class="h-px flex-1 bg-border" />
            ou
            <span class="h-px flex-1 bg-border" />
          </div>

          <GoogleButton>Continuar com Google</GoogleButton>
        </div>

        <p class="text-center text-sm text-muted-foreground">
          Já tem uma conta?{' '}
          <a
            href={String(paths.entrar())}
            class="font-medium text-foreground underline underline-offset-4"
          >
            Entrar
          </a>
        </p>
      </form>
    </AuthLayout>
  );
}
