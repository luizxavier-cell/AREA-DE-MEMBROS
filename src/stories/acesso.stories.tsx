import type { Meta, StoryObj } from 'storybook-solidjs-vite';
import { expect, userEvent, within } from 'storybook/test';

import { mockAuth } from '../lib/mock-data';
import { Screen } from './screen';

// The landing page, the sign-in and sign-up screens (Google's return and the username a
// Google sign-up creates included) and the 404 page, rendered by the real app.
const meta = {
  title: 'Telas/Acesso',
  component: Screen,
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen' },
  argTypes: { url: { control: 'text' } },
} satisfies Meta<typeof Screen>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = ReturnType<typeof within>;

const EMAIL = 'ana.souza@email.com';
const NEW_PASSWORD = 'nova-senha-123';
const WAIT = { timeout: 5000 };

async function signInWith(canvas: Canvas, password: string) {
  await userEvent.type(await canvas.findByLabelText('E-mail'), EMAIL);
  await userEvent.type(canvas.getByLabelText('Senha'), password);
  await userEvent.click(canvas.getByRole('button', { name: 'Entrar' }));
}

/** Walks the reset flow up to the code screen and returns its field. */
async function reachCodeStep(canvas: Canvas) {
  await userEvent.type(await canvas.findByLabelText('E-mail'), EMAIL);
  await userEvent.click(canvas.getByRole('button', { name: 'Enviar código' }));
  return canvas.findByLabelText('Código de verificação', {}, WAIT);
}

/** Walks the reset flow up to the new password screen and returns its field. */
async function reachPasswordStep(canvas: Canvas) {
  await userEvent.type(await reachCodeStep(canvas), mockAuth.resetCode);
  await userEvent.click(canvas.getByRole('button', { name: 'Verificar código' }));
  return canvas.findByLabelText('Nova senha', {}, WAIT);
}

/** The landing page at the root, with the example hub; its states are in Landing's stories. */
export const LandingPage: Story = {
  name: 'Landing page',
  args: { url: '/' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Construa o seu legado.',
    );
    await userEvent.click(canvas.getAllByRole('link', { name: 'Entrar no hub' })[0]);
    await expect(await canvas.findByLabelText('E-mail')).toBeVisible();
  },
};

export const Entrar: Story = { name: 'Entrar', args: { url: '/entrar' } };

/** Submitting empty fields shows the messages and focuses the first one. */
export const EntrarComErros: Story = {
  name: 'Entrar — validação',
  args: { url: '/entrar' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Entrar' }));
    await expect(await canvas.findByText('Informe um e-mail válido.')).toBeVisible();
    await expect(canvas.getByText('A senha tem pelo menos 6 caracteres.')).toBeVisible();
    await expect(canvas.getByLabelText('E-mail')).toHaveFocus();
  },
};

export const EntrarSenhaIncorreta: Story = {
  name: 'Entrar — senha incorreta',
  args: { url: '/entrar' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await signInWith(canvas, mockAuth.wrongPassword);
    await expect(await canvas.findByRole('alert', {}, WAIT)).toHaveTextContent(
      'E-mail ou senha incorretos.',
    );
    await expect(canvas.getByLabelText('Senha')).toHaveFocus();
  },
};

/** E-mail and password go straight to the member area: no confirmation step. */
export const EntrarComSucesso: Story = {
  name: 'Entrar — sucesso',
  args: { url: '/entrar' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await signInWith(canvas, 'senha-correta');
    await expect(
      await canvas.findByRole('button', { name: /menu da conta/i }, WAIT),
    ).toBeInTheDocument();
  },
};

export const EntrarCelular: Story = {
  name: 'Entrar — celular',
  args: { url: '/entrar' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

/** "Entrar com Google" is a link to the server route that starts the sign-in, outside the router. */
export const EntrarComGoogle: Story = {
  name: 'Entrar — com Google',
  args: { url: '/entrar' },
  play: async ({ canvas }) => {
    const google = await canvas.findByRole('link', { name: 'Entrar com Google' });
    await expect(google).toHaveAttribute('href', '/entrar-com-google');
    await expect(google).toHaveAttribute('rel', 'external');
  },
};

/** Back from Google without a session: the visitor said no there. */
export const EntrarGoogleCancelado: Story = {
  name: 'Entrar — Google cancelado',
  args: { url: '/entrar?erro=google-cancelado' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'O login com o Google foi cancelado.',
    );
  },
};

/** Back from Google without a session: the code expired, or the API could not be reached. */
export const EntrarGoogleFalhou: Story = {
  name: 'Entrar — Google falhou',
  args: { url: '/entrar?erro=google' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Não foi possível entrar com o Google. Tente de novo.',
    );
  },
};

/** A visitor without an account goes on to make one. */
export const EntrarCrieSuaConta: Story = {
  name: 'Entrar — crie sua conta',
  args: { url: '/entrar' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('link', { name: 'Crie sua conta' }));
    await expect(await canvas.findByRole('heading', { name: 'Crie sua conta' })).toBeVisible();
  },
};

type SignUpCanvas = Parameters<NonNullable<Story['play']>>[0]['canvas'];
type SignUpUser = Parameters<NonNullable<Story['play']>>[0]['userEvent'];

/** Fills the sign-up form and sends it. */
async function signUpWith(
  canvas: SignUpCanvas,
  user: SignUpUser,
  fields: { email: string; username: string; password: string; confirmation?: string },
) {
  await user.type(await canvas.findByLabelText('E-mail'), fields.email);
  await user.type(canvas.getByLabelText('Nome de usuário'), fields.username);
  await user.type(canvas.getByLabelText('Senha'), fields.password);
  await user.type(canvas.getByLabelText('Confirmar senha'), fields.confirmation ?? fields.password);
  await user.click(canvas.getByRole('button', { name: 'Criar conta' }));
}

export const CriarConta: Story = {
  name: 'Criar conta',
  args: { url: '/criar-conta' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('heading', { name: 'Crie sua conta' })).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Continuar com Google' })).toHaveAttribute(
      'href',
      '/entrar-com-google',
    );
    await expect(canvas.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
  },
};

/** Submitting empty fields shows each one's message and focuses the first. */
export const CriarContaValidacao: Story = {
  name: 'Criar conta — validação',
  args: { url: '/criar-conta' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: 'Criar conta' }));
    await expect(await canvas.findByText('Informe um e-mail válido.')).toBeVisible();
    await expect(canvas.getByRole('alert')).toHaveTextContent('Use de 3 a 30 caracteres.');
    await expect(canvas.getByText('Use pelo menos 8 caracteres.')).toBeVisible();
    await expect(canvas.getByLabelText('E-mail')).toHaveFocus();
  },
};

export const CriarContaSenhasDiferentes: Story = {
  name: 'Criar conta — senhas diferentes',
  args: { url: '/criar-conta' },
  play: async ({ canvas, userEvent }) => {
    await signUpWith(canvas, userEvent, {
      email: 'ana.lima@email.com',
      username: 'ana.lima',
      password: NEW_PASSWORD,
      confirmation: 'outra-senha-123',
    });
    await expect(await canvas.findByText('As senhas não conferem.')).toBeVisible();
    await expect(canvas.getByLabelText('Confirmar senha')).toHaveFocus();
  },
};

/** The API says another account of the channel has the e-mail. */
export const CriarContaEmailEmUso: Story = {
  name: 'Criar conta — e-mail em uso',
  args: { url: '/criar-conta' },
  play: async ({ canvas, userEvent }) => {
    await signUpWith(canvas, userEvent, {
      email: mockAuth.takenEmail,
      username: 'ana.lima',
      password: NEW_PASSWORD,
    });
    await expect(
      await canvas.findByText(
        'Já existe uma conta com esse e-mail. Entre com ela ou recupere a senha.',
        {},
        WAIT,
      ),
    ).toBeVisible();
    await expect(canvas.getByLabelText('E-mail')).toHaveFocus();
  },
};

/** Opened: the new member goes straight to the members area, no confirmation step. */
export const CriarContaComSucesso: Story = {
  name: 'Criar conta — sucesso',
  args: { url: '/criar-conta' },
  play: async ({ canvas, userEvent }) => {
    await signUpWith(canvas, userEvent, {
      email: 'ana.lima@email.com',
      username: 'ana.lima',
      password: NEW_PASSWORD,
    });
    await expect(
      await canvas.findByRole('button', { name: /menu da conta/i }, WAIT),
    ).toBeInTheDocument();
  },
};

export const CriarContaCelular: Story = {
  name: 'Criar conta — celular',
  args: { url: '/criar-conta' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

/** The first stop after a Google sign-up: the member creates their username. */
export const NomeDeUsuario: Story = {
  name: 'Nome de usuário',
  args: { url: '/nome-de-usuario' },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('heading', { name: 'Crie seu nome de usuário' }),
    ).toBeVisible();
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveValue('');
  },
};

export const NomeDeUsuarioDisponivel: Story = {
  name: 'Nome de usuário — disponível',
  args: { url: '/nome-de-usuario' },
  play: async ({ canvas, userEvent }) => {
    // A phone's capital first letter comes out lowercase.
    await userEvent.type(await canvas.findByLabelText('Nome de usuário'), 'Ana.lima');
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveValue('ana.lima');
    await expect(await canvas.findByText('@ana.lima está disponível', {}, WAIT)).toBeVisible();
  },
};

export const NomeDeUsuarioEmUso: Story = {
  name: 'Nome de usuário — em uso',
  args: { url: '/nome-de-usuario' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText('Nome de usuário'), mockAuth.takenUsername);
    await expect(
      await canvas.findByText(`@${mockAuth.takenUsername} já está em uso`, {}, WAIT),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Criar e continuar' }));
    await expect(await canvas.findByRole('alert', {}, WAIT)).toHaveTextContent(
      'Esse nome de usuário já está em uso. Escolha outro.',
    );
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveFocus();
  },
};

export const NomeDeUsuarioInvalido: Story = {
  name: 'Nome de usuário — inválido',
  args: { url: '/nome-de-usuario' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText('Nome de usuário'), 'ana-');
    await userEvent.click(canvas.getByRole('button', { name: 'Criar e continuar' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Use só letras minúsculas sem acento, números, ponto e sublinhado.',
    );
    await expect(canvas.getByLabelText('Nome de usuário')).toHaveAttribute('aria-invalid', 'true');
  },
};

/** Created: the member goes on to their home. */
export const NomeDeUsuarioCriado: Story = {
  name: 'Nome de usuário — criado',
  args: { url: '/nome-de-usuario' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText('Nome de usuário'), 'ana.lima');
    await userEvent.click(canvas.getByRole('button', { name: 'Criar e continuar' }));
    await expect(
      await canvas.findByRole('button', { name: /menu da conta/i }, WAIT),
    ).toBeInTheDocument();
  },
};

export const NomeDeUsuarioCelular: Story = {
  name: 'Nome de usuário — celular',
  args: { url: '/nome-de-usuario' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

export const RecuperarSenha: Story = {
  name: 'Recuperar senha — e-mail',
  args: { url: '/recuperar-senha' },
};

export const RecuperarSenhaValidacao: Story = {
  name: 'Recuperar senha — e-mail inválido',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Enviar código' }));
    await expect(await canvas.findByText('Informe um e-mail válido.')).toBeVisible();
    await expect(canvas.getByLabelText('E-mail')).toHaveFocus();
  },
};

export const RecuperarSenhaCodigo: Story = {
  name: 'Recuperar senha — código',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await reachCodeStep(canvas)).toHaveFocus();
    await expect(canvas.getByRole('button', { name: /Reenviar código em/ })).toBeDisabled();
  },
};

export const RecuperarSenhaCodigoIncorreto: Story = {
  name: 'Recuperar senha — código incorreto',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await reachCodeStep(canvas), '000000');
    await userEvent.click(canvas.getByRole('button', { name: 'Verificar código' }));
    await expect(await canvas.findByText(/Código incorreto ou expirado/, {}, WAIT)).toBeVisible();
    await expect(canvas.getByLabelText('Código de verificação')).toHaveValue('');
  },
};

export const RecuperarSenhaCodigoCelular: Story = {
  ...RecuperarSenhaCodigo,
  name: 'Recuperar senha — código no celular',
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};

export const RecuperarSenhaNova: Story = {
  name: 'Recuperar senha — nova senha',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await reachPasswordStep(canvas)).toHaveFocus();
  },
};

export const RecuperarSenhaDiferentes: Story = {
  name: 'Recuperar senha — senhas diferentes',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await reachPasswordStep(canvas), NEW_PASSWORD);
    await userEvent.type(canvas.getByLabelText('Confirmar nova senha'), 'outra-senha-123');
    await userEvent.click(canvas.getByRole('button', { name: 'Salvar nova senha' }));
    await expect(await canvas.findByText('As senhas não conferem.')).toBeVisible();
    await expect(canvas.getByLabelText('Confirmar nova senha')).toHaveFocus();
  },
};

export const RecuperarSenhaConcluida: Story = {
  name: 'Recuperar senha — concluída',
  args: { url: '/recuperar-senha' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await reachPasswordStep(canvas), NEW_PASSWORD);
    await userEvent.type(canvas.getByLabelText('Confirmar nova senha'), NEW_PASSWORD);
    await userEvent.click(canvas.getByRole('button', { name: 'Salvar nova senha' }));
    await expect(
      await canvas.findByRole('heading', { name: 'Senha alterada' }, WAIT),
    ).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Ir para o login' })).toBeVisible();
  },
};

export const PaginaNaoEncontrada: Story = {
  name: 'Página não encontrada (404)',
  args: { url: '/pagina-que-nao-existe' },
};
