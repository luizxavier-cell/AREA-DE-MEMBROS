import { Title } from '@solidjs/meta';
import { useNavigate } from '@solidjs/router';
import { Match, Show, Switch, createSignal, onCleanup } from 'solid-js';
import { Check, LoaderCircle, X } from 'lucide';

import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/form';
import { Icon } from '../components/ui/icon';
import { checkUsername, createUsername } from '../lib/api';
import { platform } from '../lib/config';
import { USERNAME_MAX, usernameProblem } from '../lib/username';
import { paths } from '../router';

/** How long typing has to pause before the name is looked up. */
const CHECK_DELAY_MS = 400;

type Availability = 'checando' | 'livre' | 'em-uso';

/**
 * The first stop of a member who came in with Google. The API opens their
 * account with a placeholder username (a UUID), and every members' page
 * sends them here until they make their own (src/middleware.ts). For the
 * member it is the last step of signing up: they create their username,
 * which is the API changing the one they have.
 */
export default function UsernamePage() {
  const navigate = useNavigate();
  const [problem, setProblem] = createSignal<string | null>(null);
  const [availability, setAvailability] = createSignal<Availability | null>(null);
  const [name, setName] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Bumped on every keystroke, so a lookup that answers late is dropped. */
  let lookup = 0;
  onCleanup(() => clearTimeout(timer));

  const onInput = (event: InputEvent & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget;
    // Usernames are lowercase: a phone's capital first letter is not a mistake to report.
    const value = input.value.toLowerCase();
    if (value !== input.value) input.value = value;
    setName(value);
    setProblem(null);
    clearTimeout(timer);
    const ticket = ++lookup;
    if (usernameProblem(value)) {
      setAvailability(null);
      return;
    }
    setAvailability('checando');
    timer = setTimeout(async () => {
      let free: boolean | null;
      try {
        free = await checkUsername(value);
      } catch {
        free = null; // The lookup is a courtesy: the submit is what decides.
      }
      if (ticket !== lookup) return;
      setAvailability(free === null ? null : free ? 'livre' : 'em-uso');
    }, CHECK_DELAY_MS);
  };

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const input = event.currentTarget.querySelector<HTMLInputElement>('#usuario')!;
    const value = input.value.trim();

    const found = usernameProblem(value);
    if (found) {
      setProblem(found);
      input.focus();
      return;
    }

    clearTimeout(timer);
    lookup++;
    setSubmitting(true);
    const result = await createUsername(value);
    setSubmitting(false);
    if (result === 'feito') {
      navigate(String(paths.inicio()), { replace: true });
      return;
    }
    setAvailability(null);
    setProblem(
      result === 'em-uso'
        ? 'Esse nome de usuário já está em uso. Escolha outro.'
        : 'Esse nome de usuário não pode ser usado. Escolha outro.',
    );
    input.focus();
  };

  return (
    <AuthLayout>
      <Title>{`Crie seu nome de usuário · ${platform.name}`}</Title>
      <form class="flex flex-col gap-6" novalidate onSubmit={submit}>
        <div class="flex flex-col gap-2 text-center">
          <h1 class="text-2xl font-semibold tracking-tight">Crie seu nome de usuário</h1>
          <p class="text-sm text-balance text-muted-foreground">
            {`É como você vai aparecer na área de membros e nas conversas com ${platform.creator.name}.`}
          </p>
        </div>

        <div class="grid gap-5">
          <div class="grid gap-2">
            <Label for="usuario">Nome de usuário</Label>
            <div class="relative">
              <span
                aria-hidden="true"
                class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground"
              >
                @
              </span>
              <Input
                id="usuario"
                name="usuario"
                class="pl-7"
                autocomplete="off"
                autocapitalize="none"
                autocorrect="off"
                spellcheck={false}
                maxlength={USERNAME_MAX}
                placeholder="seu.nome"
                aria-invalid={problem() ? 'true' : undefined}
                aria-describedby={problem() ? 'usuario-erro usuario-dica' : 'usuario-dica'}
                onInput={onInput}
                required
              />
            </div>
            <Show when={problem()}>
              {(message) => (
                <p id="usuario-erro" role="alert" class="text-sm text-destructive">
                  {message()}
                </p>
              )}
            </Show>
            <p id="usuario-dica" class="text-sm text-muted-foreground">
              De 3 a 30 caracteres: letras minúsculas, números, ponto e sublinhado.
            </p>
            <p aria-live="polite" class="min-h-5 text-sm">
              <Switch>
                <Match when={availability() === 'checando'}>
                  <span class="flex items-center gap-1.5 text-muted-foreground">
                    <Icon icon={LoaderCircle} class="animate-spin" />
                    Verificando…
                  </span>
                </Match>
                <Match when={availability() === 'livre'}>
                  <span class="flex items-center gap-1.5 text-success">
                    <Icon icon={Check} />
                    {`@${name()} está disponível`}
                  </span>
                </Match>
                <Match when={availability() === 'em-uso'}>
                  <span class="flex items-center gap-1.5 text-destructive">
                    <Icon icon={X} />
                    {`@${name()} já está em uso`}
                  </span>
                </Match>
              </Switch>
            </p>
          </div>

          <Button type="submit" class="w-full" disabled={submitting()}>
            <Show when={submitting()}>
              <Icon icon={LoaderCircle} class="animate-spin" />
            </Show>
            {submitting() ? 'Criando…' : 'Criar e continuar'}
          </Button>
        </div>

        <p class="text-center text-sm text-muted-foreground">
          Não é você?{' '}
          <a
            href={String(paths.entrar())}
            class="font-medium text-foreground underline underline-offset-4"
          >
            Entrar com outra conta
          </a>
        </p>
      </form>
    </AuthLayout>
  );
}
