import { Match, Show, Switch, createSignal, onCleanup } from 'solid-js';
import { Check, LoaderCircle, X } from 'lucide';

import { checkUsername } from '../lib/api';
import { USERNAME_MAX, usernameProblem } from '../lib/username';
import { Input, Label } from './ui/form';
import { Icon } from './ui/icon';

/** How long typing has to pause before the name is looked up. */
const CHECK_DELAY_MS = 400;

type Availability = 'checando' | 'livre' | 'em-uso';

type UsernameFieldProps = {
  /**
   * What is wrong with the name, as the form found on submit. It stands in
   * for the availability line, so a lookup that answers late never contradicts it.
   */
  problem?: string | null;
  /** The member typed: the form drops its message. */
  onEdit?: () => void;
};

/**
 * The username field of a form (`#usuario`, submitted as `usuario`): an `@`
 * before it, the API's rules under it, and whether the name is free on the
 * channel, looked up as the member pauses typing. The lookup is a courtesy:
 * the form's submit is what decides.
 */
export function UsernameField(props: UsernameFieldProps) {
  const [availability, setAvailability] = createSignal<Availability | null>(null);
  const [name, setName] = createSignal('');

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
    props.onEdit?.();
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
        free = null;
      }
      if (ticket !== lookup) return;
      setAvailability(free === null ? null : free ? 'livre' : 'em-uso');
    }, CHECK_DELAY_MS);
  };

  return (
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
          autocomplete="username"
          autocapitalize="none"
          autocorrect="off"
          spellcheck={false}
          maxlength={USERNAME_MAX}
          placeholder="seu.nome"
          aria-invalid={props.problem ? 'true' : undefined}
          aria-describedby={props.problem ? 'usuario-erro usuario-dica' : 'usuario-dica'}
          onInput={onInput}
          required
        />
      </div>
      <Show when={props.problem}>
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
        <Show when={!props.problem}>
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
        </Show>
      </p>
    </div>
  );
}
