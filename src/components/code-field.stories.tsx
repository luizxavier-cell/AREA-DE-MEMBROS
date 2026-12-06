import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, fn } from 'storybook/test';
import { createSignal, untrack } from 'solid-js';

import { CODE_MESSAGES } from '../lib/account';
import { CodeField, ResendButton } from './code-field';

// The code every e-mailed flow asks for (the password's reset and change,
// the e-mail's confirmation and change), and the button that sends a new one.

const meta = {
  component: CodeField,
  args: { id: 'codigo', value: '', onValueChange: fn() },
  // The field is controlled: the story keeps what is typed.
  render: (args) => {
    const [value, setValue] = createSignal(untrack(() => args.value));
    return (
      <div class="w-80">
        <CodeField
          {...args}
          value={value()}
          onValueChange={(next) => {
            setValue(next);
            args.onValueChange(next);
          }}
        />
      </div>
    );
  },
} satisfies Meta<typeof CodeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const field = canvas.getByLabelText('Código de verificação');
    await userEvent.type(field, '12a3456');
    await expect(field).toHaveValue('123456');
    await expect(args.onValueChange).toHaveBeenLastCalledWith('123456');
  },
};

/** The API refused the code: the line under the field says why, and the field is marked. */
export const Recusado: Story = {
  args: { value: '000000', error: CODE_MESSAGES.codigo },
  play: async ({ canvas }) => {
    const field = canvas.getByLabelText('Código de verificação');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(CODE_MESSAGES.codigo);
  },
};

/** A new code is on its way. */
export const NovoCodigo: Story = {
  name: 'Novo código',
  args: { notice: 'Enviamos um novo código para ana.souza@email.com.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Enviamos um novo código');
  },
};

/** Right after a code was sent: the API holds the next one back for a minute. */
export const ReenviarAguardando: StoryObj<typeof ResendButton> = {
  name: 'Reenviar — aguardando',
  args: { onResend: fn() },
  render: (args) => <ResendButton {...args} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Reenviar código em \d+s/ })).toBeDisabled();
  },
};

/** The wait is over: a press sends a new code and starts the wait again. */
export const ReenviarPronto: StoryObj<typeof ResendButton> = {
  name: 'Reenviar — pronto',
  args: { onResend: fn(), wait: 0 },
  render: (args) => <ResendButton {...args} />,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Reenviar código' }));
    await expect(args.onResend).toHaveBeenCalledOnce();
    await expect(canvas.getByRole('button', { name: /Reenviar código em/ })).toBeDisabled();
  },
};
