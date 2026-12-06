import { Show } from 'solid-js';

import { Label } from './ui/form';
import { PasswordInput } from './ui/password-input';

export type NewPasswordErrors = { password?: string; confirmation?: string };

/**
 * A new password and its confirmation (`#nova`, `#confirmacao`), each with
 * the line that says what is wrong with it. The account's e-mail rides
 * along, hidden, so a password manager saves the new password under it.
 */
export function NewPasswordFields(props: { email: string; errors: NewPasswordErrors }) {
  return (
    <>
      <input type="text" autocomplete="username" value={props.email} readonly hidden />
      <div class="grid gap-2">
        <Label for="nova">Nova senha</Label>
        <PasswordInput
          id="nova"
          name="nova"
          autocomplete="new-password"
          aria-invalid={props.errors.password ? 'true' : undefined}
          aria-describedby={props.errors.password ? 'nova-erro' : undefined}
          required
        />
        <Show when={props.errors.password}>
          <p id="nova-erro" class="text-sm text-destructive">
            {props.errors.password}
          </p>
        </Show>
      </div>
      <div class="grid gap-2">
        <Label for="confirmacao">Confirmar nova senha</Label>
        <PasswordInput
          id="confirmacao"
          name="confirmacao"
          autocomplete="new-password"
          aria-invalid={props.errors.confirmation ? 'true' : undefined}
          aria-describedby={props.errors.confirmation ? 'confirmacao-erro' : undefined}
          required
        />
        <Show when={props.errors.confirmation}>
          <p id="confirmacao-erro" class="text-sm text-destructive">
            {props.errors.confirmation}
          </p>
        </Show>
      </div>
    </>
  );
}
