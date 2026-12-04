import { Title } from '@solidjs/meta';
import { useNavigate } from '@solidjs/router';
import { Show, createSignal } from 'solid-js';
import { LoaderCircle } from 'lucide';

import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';
import { Icon } from '../components/ui/icon';
import { UsernameField } from '../components/username-field';
import { createUsername } from '../lib/api';
import { platform } from '../lib/config';
import { usernameProblem } from '../lib/username';
import { paths } from '../router';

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
  const [submitting, setSubmitting] = createSignal(false);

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

    setSubmitting(true);
    const result = await createUsername(value);
    setSubmitting(false);
    if (result === 'feito') {
      navigate(String(paths.inicio()), { replace: true });
      return;
    }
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
          <UsernameField problem={problem()} onEdit={() => setProblem(null)} />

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
