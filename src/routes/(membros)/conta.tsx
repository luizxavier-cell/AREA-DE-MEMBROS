import { Title } from '@solidjs/meta';
import { useSearchParams, type RouteDefinition } from '@solidjs/router';
import { For, Match, Show, Switch, createMemo, createSignal, onSettled, untrack } from 'solid-js';
import { Check, CircleCheck, Monitor, Moon, Sun, type IconNode } from 'lucide';

import { CodeField, ResendButton } from '../../components/code-field';
import { NewPasswordFields, type NewPasswordErrors } from '../../components/new-password-fields';
import { PageHeader } from '../../components/site-header';
import { Badge } from '../../components/ui/badge';
import { Button, buttonVariants } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Input, Label, Switch as Toggle } from '../../components/ui/form';
import { Icon } from '../../components/ui/icon';
import { Avatar } from '../../components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  CODE_LENGTH,
  CODE_MESSAGES,
  LIMIT_MESSAGE,
  PASSWORD_MAX,
  PASSWORD_MIN,
  deletionDate,
  newPasswordProblem,
  type CodeResult,
} from '../../lib/account';
import {
  changePassword,
  confirmEmailChange,
  getMember,
  getNotificationSettings,
  requestEmailChange,
  saveNotificationSettings,
  sendPasswordCode,
  sendVerificationCode,
  verifyEmail,
} from '../../lib/api';
import { platform } from '../../lib/config';
import { NOTIFICATION_GROUPS, groupOn, mutedKinds } from '../../lib/notifications';
import { getThemePreference, setThemePreference, type ThemePreference } from '../../lib/theme';
import { formatDate } from '../../lib/utils';
import { paths } from '../../router';

export const route = {
  preload: () => {
    void getMember();
    void getNotificationSettings();
  },
} satisfies RouteDefinition;

export default function AccountPage() {
  return (
    <>
      <Title>{`Minha conta · ${platform.name}`}</Title>

      <div class="flex flex-1 flex-col gap-6 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-10">
        <PageHeader
          title="Minha conta"
          description="Gerencie seus dados, sua senha e suas preferências."
        />

        <Tabs defaultValue="perfil" class="gap-6">
          <TabsList aria-label="Seções da conta" class="max-w-full overflow-x-auto">
            <TabsTrigger value="perfil">Perfil</TabsTrigger>
            <TabsTrigger value="seguranca">Segurança</TabsTrigger>
            <TabsTrigger value="notificacoes">Notificações</TabsTrigger>
            <TabsTrigger value="aparencia">Aparência</TabsTrigger>
          </TabsList>
          <TabsContent value="perfil">
            <ProfileSection />
          </TabsContent>
          <TabsContent value="seguranca">
            <SecuritySection />
          </TabsContent>
          <TabsContent value="notificacoes">
            <NotificationsSection />
          </TabsContent>
          <TabsContent value="aparencia">
            <AppearanceSection />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

function SavedMessage(props: { show: boolean; children: string }) {
  return (
    <Show when={props.show}>
      <span role="status" class="flex items-center gap-1.5 text-sm text-success">
        <Icon icon={Check} />
        {props.children}
      </span>
    </Show>
  );
}

/** A card's buttons: in a row, the main one last; stacked on phones, the main one first. */
const actions = 'flex-wrap justify-end gap-3 border-t max-sm:flex-col-reverse max-sm:items-stretch';

/** Who the member is on the channel, then their e-mail. */
function ProfileSection() {
  const member = createMemo(() => getMember());

  return (
    <div class="grid max-w-2xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Perfil</CardTitle>
        </CardHeader>
        <CardContent class="flex items-center gap-4">
          <Avatar
            name={member().username}
            src={member().avatarUrl}
            class="size-16"
            fallbackClass="bg-primary/10 text-lg text-primary"
          />
          <div class="min-w-0 space-y-1">
            <p class="truncate text-lg font-semibold">@{member().username}</p>
            <p class="text-sm text-muted-foreground">
              Membro desde {formatDate(member().memberSince)}
            </p>
          </div>
        </CardContent>
      </Card>
      <EmailCard />
    </div>
  );
}

/**
 * The member's e-mail: whether it is confirmed, and the code flows that
 * confirm it and change it. Unconfirmed, it says from when the API deletes
 * the account; changing it confirms the new address, and ends the session.
 * `?email=trocar` (the banner's "Trocar e-mail") opens on the change.
 */
function EmailCard() {
  const member = createMemo(() => getMember());
  const [params] = useSearchParams<{ email?: string }>();
  const [step, setStep] = createSignal<
    'ver' | 'confirmar' | 'trocar' | 'trocar-codigo' | 'trocado'
  >(untrack(() => (params.email === 'trocar' ? 'trocar' : 'ver')));
  const [newEmail, setNewEmail] = createSignal('');
  const [status, setStatus] = createSignal('');
  const [error, setError] = createSignal('');
  const [sending, setSending] = createSignal(false);

  const back = (message = '') => {
    setStatus(message);
    setError('');
    setStep('ver');
  };

  const sendConfirmation = async () => {
    setStatus('');
    setError('');
    setSending(true);
    const sent = await sendVerificationCode();
    setSending(false);
    if (sent === 'enviado') return setStep('confirmar');
    if (sent === 'limite') return setError(LIMIT_MESSAGE);
    setStatus('Seu e-mail já está confirmado.');
  };

  return (
    <Card id="email">
      <CardHeader>
        <CardTitle>E-mail</CardTitle>
        <CardDescription>Onde você entra e recebe os códigos da sua conta.</CardDescription>
      </CardHeader>
      <Switch>
        <Match when={step() === 'ver'}>
          <CardContent class="grid gap-3">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="font-medium break-words">{member().email}</span>
              <Show
                when={member().emailVerified}
                fallback={<Badge variant="destructive">Não confirmado</Badge>}
              >
                <Badge variant="success">
                  <Icon icon={CircleCheck} />
                  Confirmado
                </Badge>
              </Show>
            </div>
            <Show when={!member().emailVerified}>
              <p class="text-sm text-muted-foreground">
                Confirme até{' '}
                <span class="font-medium text-foreground">
                  {formatDate(deletionDate(member().memberSince))}
                </span>
                : sem a confirmação, a sua conta é apagada nessa data. Cadastrou o e-mail errado?
                Troque-o: a troca já confirma o novo.
              </p>
            </Show>
            <Show when={error()}>
              <p class="text-sm text-destructive">{error()}</p>
            </Show>
            <SavedMessage show={!!status()}>{status()}</SavedMessage>
          </CardContent>
          <CardFooter class={actions}>
            <Button
              type="button"
              variant={member().emailVerified ? 'outline' : 'ghost'}
              onClick={() => {
                setStatus('');
                setError('');
                setStep('trocar');
              }}
            >
              Trocar e-mail
            </Button>
            <Show when={!member().emailVerified}>
              <Button type="button" disabled={sending()} onClick={sendConfirmation}>
                {sending() ? 'Enviando…' : 'Enviar código de confirmação'}
              </Button>
            </Show>
          </CardFooter>
        </Match>
        <Match when={step() === 'confirmar'}>
          <CodeForm
            id="codigo-email"
            email={member().email}
            submitLabel="Confirmar e-mail"
            busyLabel="Confirmando…"
            onSubmit={verifyEmail}
            onResend={sendVerificationCode}
            onDone={() => back('E-mail confirmado')}
            onCancel={() => back()}
          />
        </Match>
        <Match when={step() === 'trocar'}>
          <NewEmailForm
            current={member().email}
            onSent={(email) => {
              setNewEmail(email);
              setStep('trocar-codigo');
            }}
            onCancel={() => back()}
          />
        </Match>
        <Match when={step() === 'trocar-codigo'}>
          <CodeForm
            id="codigo-troca"
            email={newEmail()}
            submitLabel="Trocar e-mail"
            busyLabel="Trocando…"
            onSubmit={confirmEmailChange}
            onResend={() => requestEmailChange(newEmail())}
            onDone={() => setStep('trocado')}
            onCancel={() => back()}
          />
        </Match>
        <Match when={step() === 'trocado'}>
          <CardContent>
            <p role="status" class="text-sm">
              E-mail trocado para <span class="font-medium break-words">{newEmail()}</span>. Por
              segurança, entre de novo com ele.
            </p>
          </CardContent>
          <CardFooter class="justify-end border-t">
            <a href={String(paths.entrar())} class={buttonVariants()}>
              Entrar de novo
            </a>
          </CardFooter>
        </Match>
      </Switch>
    </Card>
  );
}

/**
 * The code the API e-mailed to an address, checked by `onSubmit`: `feito`
 * goes on, a refused code says why and empties the field.
 */
function CodeForm(props: {
  id: string;
  email: string;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (code: string) => Promise<CodeResult>;
  onResend: () => Promise<string>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = createSignal('');
  const [error, setError] = createSignal('');
  const [notice, setNotice] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  let field: HTMLInputElement | undefined;

  onSettled(() => {
    field?.focus();
  });

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (code().length < CODE_LENGTH) {
      setError(`Digite os ${CODE_LENGTH} dígitos do código.`);
      field?.focus();
      return;
    }
    setNotice('');
    setBusy(true);
    const result = await props.onSubmit(code());
    setBusy(false);
    if (result === 'feito') return props.onDone();
    setError(CODE_MESSAGES[result]);
    setCode('');
    field?.focus();
  };

  const resend = async () => {
    setError('');
    setCode('');
    const sent = await props.onResend();
    setNotice(sent === 'limite' ? LIMIT_MESSAGE : `Enviamos um novo código para ${props.email}.`);
    field?.focus();
  };

  return (
    <form class="contents" novalidate onSubmit={submit}>
      <CardContent class="grid gap-4">
        <p class="text-sm text-muted-foreground">
          Digite o código de {CODE_LENGTH} dígitos que enviamos para{' '}
          <span class="font-medium break-words text-foreground">{props.email}</span>. Confira também
          a caixa de spam.
        </p>
        <CodeField
          ref={field}
          id={props.id}
          value={code()}
          onValueChange={(value) => {
            setCode(value);
            setError('');
          }}
          error={error()}
          notice={notice()}
        />
      </CardContent>
      <CardFooter class={actions}>
        <Button type="button" variant="ghost" onClick={() => props.onCancel()}>
          Cancelar
        </Button>
        <ResendButton onResend={resend} />
        <Button type="submit" disabled={busy()}>
          {busy() ? props.busyLabel : props.submitLabel}
        </Button>
      </CardFooter>
    </form>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The address the member's e-mail moves to: the API sends the code there. */
function NewEmailForm(props: {
  current: string;
  onSent: (email: string) => void;
  onCancel: () => void;
}) {
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  let field: HTMLInputElement | undefined;

  onSettled(() => {
    field?.focus();
  });

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('novo-email') ?? '').trim();
    const refuse = (message: string) => {
      setError(message);
      field?.focus();
    };
    if (!EMAIL_PATTERN.test(email)) return refuse('Informe um e-mail válido.');
    if (email.toLowerCase() === props.current.toLowerCase()) {
      return refuse('Esse já é o seu e-mail.');
    }
    setBusy(true);
    const sent = await requestEmailChange(email);
    setBusy(false);
    if (sent === 'enviado') return props.onSent(email);
    if (sent === 'em-uso') return refuse('Outra conta já usa esse e-mail.');
    if (sent === 'limite') return refuse(LIMIT_MESSAGE);
    refuse('Informe um e-mail válido.');
  };

  return (
    <form class="contents" novalidate onSubmit={submit}>
      <CardContent class="grid gap-2">
        <Label for="novo-email">Novo e-mail</Label>
        <Input
          ref={field}
          id="novo-email"
          name="novo-email"
          type="email"
          autocomplete="email"
          placeholder="voce@email.com"
          aria-invalid={error() ? 'true' : undefined}
          aria-describedby="novo-email-ajuda"
          required
        />
        <p
          id="novo-email-ajuda"
          class={error() ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
        >
          {error() ||
            'Enviaremos um código para o novo e-mail. Depois da troca, você entra de novo com ele.'}
        </p>
      </CardContent>
      <CardFooter class={actions}>
        <Button type="button" variant="ghost" onClick={() => props.onCancel()}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy()}>
          {busy() ? 'Enviando…' : 'Enviar código'}
        </Button>
      </CardFooter>
    </form>
  );
}

/**
 * The password changes with a code e-mailed to the member (the API checks
 * no current password): first the code is sent, then it comes back with
 * the new password. The member stays signed in.
 */
function SecuritySection() {
  const member = createMemo(() => getMember());
  const [step, setStep] = createSignal<'inicio' | 'codigo'>('inicio');
  const [error, setError] = createSignal('');
  const [saved, setSaved] = createSignal(false);
  const [sending, setSending] = createSignal(false);

  const send = async () => {
    setError('');
    setSaved(false);
    setSending(true);
    const sent = await sendPasswordCode();
    setSending(false);
    if (sent === 'limite') return setError(LIMIT_MESSAGE);
    setStep('codigo');
  };

  return (
    <Card class="max-w-2xl">
      <CardHeader>
        <CardTitle>Alterar senha</CardTitle>
        <CardDescription>
          <Show
            when={step() === 'codigo'}
            fallback={
              <>
                Enviaremos um código de {CODE_LENGTH} dígitos para{' '}
                <span class="break-words">{member().email}</span> e, com ele, você cria a nova
                senha.
              </>
            }
          >
            Digite o código que enviamos para <span class="break-words">{member().email}</span>{' '}
            (confira também a caixa de spam) e a nova senha.
          </Show>
        </CardDescription>
      </CardHeader>
      <Show
        when={step() === 'codigo'}
        fallback={
          <CardFooter class={actions}>
            <Show when={error()}>
              <p class="mr-auto text-sm text-destructive">{error()}</p>
            </Show>
            <SavedMessage show={saved()}>Senha atualizada</SavedMessage>
            <Button type="button" disabled={sending()} onClick={send}>
              {sending() ? 'Enviando…' : 'Enviar código'}
            </Button>
          </CardFooter>
        }
      >
        <PasswordCodeForm
          email={member().email}
          onDone={() => {
            setStep('inicio');
            setSaved(true);
          }}
          onCancel={() => setStep('inicio')}
        />
      </Show>
    </Card>
  );
}

function PasswordCodeForm(props: { email: string; onDone: () => void; onCancel: () => void }) {
  const [code, setCode] = createSignal('');
  const [errors, setErrors] = createSignal<NewPasswordErrors & { code?: string }>({});
  const [notice, setNotice] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  let field: HTMLInputElement | undefined;

  onSettled(() => {
    field?.focus();
  });

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get('nova') ?? '');
    const focus = (selector: string) => form.querySelector<HTMLInputElement>(selector)?.focus();

    if (code().length < CODE_LENGTH) {
      setErrors({ code: `Digite os ${CODE_LENGTH} dígitos do código.` });
      field?.focus();
      return;
    }
    const problem = newPasswordProblem(password, String(data.get('confirmacao') ?? ''));
    if (problem) {
      setErrors({ [problem.field]: problem.message });
      focus(problem.field === 'password' ? '#nova' : '#confirmacao');
      return;
    }

    setErrors({});
    setNotice('');
    setBusy(true);
    const result = await changePassword(code(), password);
    setBusy(false);
    if (result === 'feito') return props.onDone();
    if (result === 'senha') {
      setErrors({ password: `Use de ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres.` });
      focus('#nova');
      return;
    }
    setErrors({ code: CODE_MESSAGES[result] });
    setCode('');
    field?.focus();
  };

  const resend = async () => {
    setErrors({});
    setCode('');
    const sent = await sendPasswordCode();
    setNotice(sent === 'limite' ? LIMIT_MESSAGE : `Enviamos um novo código para ${props.email}.`);
    field?.focus();
  };

  return (
    <form class="contents" novalidate onSubmit={submit}>
      <CardContent class="grid gap-5">
        <CodeField
          ref={field}
          id="codigo-senha"
          value={code()}
          onValueChange={(value) => {
            setCode(value);
            setErrors((current) => ({ ...current, code: undefined }));
          }}
          error={errors().code}
          notice={notice()}
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <NewPasswordFields email={props.email} errors={errors()} />
        </div>
      </CardContent>
      <CardFooter class={actions}>
        <Button type="button" variant="ghost" onClick={() => props.onCancel()}>
          Cancelar
        </Button>
        <ResendButton onResend={resend} />
        <Button type="submit" disabled={busy()}>
          {busy() ? 'Salvando…' : 'Atualizar senha'}
        </Button>
      </CardFooter>
    </form>
  );
}

/**
 * What the bell tells the member about, by the kinds the API lets them turn
 * off (`muted_kinds`): a group's switch off mutes all of its kinds.
 */
function NotificationsSection() {
  const settings = createMemo(() => getNotificationSettings());
  const [saved, setSaved] = createSignal(false);
  const [saving, setSaving] = createSignal(false);

  const save = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const off = NOTIFICATION_GROUPS.filter((group) => data.get(group.id) !== 'on').map(
      (group) => group.id,
    );
    setSaving(true);
    await saveNotificationSettings(mutedKinds(off));
    setSaving(false);
    setSaved(true);
  };

  return (
    <Card class="max-w-2xl">
      <form onSubmit={save} class="contents">
        <CardHeader>
          <CardTitle>Notificações</CardTitle>
          <CardDescription>Escolha sobre o que o sino avisa você.</CardDescription>
        </CardHeader>
        <CardContent class="divide-y">
          <For each={NOTIFICATION_GROUPS}>
            {(group) => (
              <div class="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                <div class="space-y-1">
                  <Label for={`notif-${group.id}`}>{group.label}</Label>
                  <p id={`notif-${group.id}-desc`} class="text-sm text-muted-foreground">
                    {group.description}
                  </p>
                </div>
                <Toggle
                  id={`notif-${group.id}`}
                  name={group.id}
                  aria-describedby={`notif-${group.id}-desc`}
                  defaultChecked={groupOn(group.id, settings().muted)}
                  onChange={() => setSaved(false)}
                />
              </div>
            )}
          </For>
        </CardContent>
        <CardFooter class="justify-end gap-3 border-t">
          <SavedMessage show={saved()}>Preferências salvas</SavedMessage>
          <Button type="submit" disabled={saving()}>
            {saving() ? 'Salvando…' : 'Salvar preferências'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

const themeOptions: { value: ThemePreference; label: string; icon: IconNode }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Automático', icon: Monitor },
];

function AppearanceSection() {
  const [theme, setTheme] = createSignal<ThemePreference>('system');
  // The saved preference lives in this browser; read it once on screen.
  onSettled(() => {
    setTheme(getThemePreference());
  });

  return (
    <Card class="max-w-2xl">
      <CardHeader>
        <CardTitle>Aparência</CardTitle>
        <CardDescription>
          Escolha o tema neste dispositivo. No automático (padrão), a área de membros segue o tema
          claro ou escuro do aparelho.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <fieldset class="grid grid-cols-3 gap-3">
          <legend class="sr-only">Tema</legend>
          <For each={themeOptions}>
            {(option) => (
              <label class="flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-4 text-sm transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
                <input
                  type="radio"
                  name="tema"
                  value={option.value}
                  checked={theme() === option.value}
                  class="sr-only"
                  onChange={() => {
                    setTheme(option.value);
                    setThemePreference(option.value);
                  }}
                />
                <Icon icon={option.icon} class="size-5" />
                {option.label}
              </label>
            )}
          </For>
        </fieldset>
      </CardContent>
    </Card>
  );
}
