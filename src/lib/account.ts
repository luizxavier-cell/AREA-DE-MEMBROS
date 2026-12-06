// The member's own account as the API keeps it (`GET /domain_users/me`), and
// what its code flows answer: the password's reset or change, the e-mail's
// confirmation and its change. Each of them e-mails a one-time code
// (api_lucky's `OneTimePassword`): 6 digits, good for 15 minutes and 5
// tries, a new one at most every 60 s and 5 in an hour.
//
// Pure, so the pages and the server share it.
import { photoUrl, type ApiProfileAsset } from './channel';
import type { Member } from './types';

export const CODE_LENGTH = 6;

/** How long the API holds a new code back after one was sent. */
export const RESEND_COOLDOWN_SEC = 60;

/** The API's bounds for a password (`PasswordValidations`; BCrypt reads no more than 72 bytes). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

/** The account as `GET /domain_users/me` answers it. Only the fields used here. */
export type ApiDomainUser = {
  id: string;
  email: string;
  username: string;
  verified_mail: boolean;
  profile_asset: ApiProfileAsset;
  created_at: string;
};

export function toMember(user: ApiDomainUser): Member {
  const avatar = photoUrl(user.profile_asset);
  return {
    username: user.username,
    email: user.email,
    emailVerified: user.verified_mail,
    memberSince: user.created_at,
    ...(avatar ? { avatarUrl: avatar } : {}),
  };
}

/**
 * From when an account whose e-mail is still unconfirmed is deleted: a
 * month after it opened (api_lucky's `DeleteNotVerifiedDomainUsers`, a
 * daily sweep of those opened `1.month.ago` or earlier). A month on as
 * Crystal counts it: from the 31st of January to the last day of February.
 */
export function deletionDate(memberSince: string): string {
  const opened = new Date(memberSince);
  const date = new Date(opened);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(opened.getUTCDate(), lastDay));
  return date.toISOString();
}

/** What is wrong with a new password and its confirmation, by the API's rules; null when nothing. */
export function newPasswordProblem(
  password: string,
  confirmation: string,
): { field: 'password' | 'confirmation'; message: string } | null {
  if (password.length < PASSWORD_MIN) {
    return {
      field: 'password',
      message: `A nova senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`,
    };
  }
  if (password.length > PASSWORD_MAX) {
    return {
      field: 'password',
      message: `A nova senha pode ter no máximo ${PASSWORD_MAX} caracteres.`,
    };
  }
  if (password !== confirmation)
    return { field: 'confirmation', message: 'As senhas não conferem.' };
  return null;
}

/** A code was asked for: `enviado`, or `limite` when the API holds new ones back for now. */
export type CodeSent = 'enviado' | 'limite';

/**
 * Why the API refused a code: `tentativas` once it had its 5 tries (only a
 * new code starts them over), `codigo` when it is wrong, expired or used.
 */
export type CodeRefusal = 'codigo' | 'tentativas';

/** What a code answers: `feito`, or why it was refused. */
export type CodeResult = 'feito' | CodeRefusal;

/** What a new password answers: also `senha`, when the API's rules refuse the password. */
export type PasswordResult = CodeResult | 'senha';

/** What asking to change the e-mail answers: also why the new address was refused. */
export type EmailChangeSent = CodeSent | 'em-uso' | 'invalido';

/** What asking to confirm the e-mail answers: also `confirmado`, when it already is. */
export type VerificationSent = CodeSent | 'confirmado';

/** The API's messages by field, on a 400 (`ErrorSerializer`). */
type FieldErrors = Partial<Record<string, string[]>>;

const fieldErrors = (body: unknown): FieldErrors =>
  (body as { errors?: FieldErrors } | null)?.errors ?? {};

/** Why the API refused the code in a 400's body. */
export function codeRefusal(body: unknown): CodeRefusal {
  const messages = fieldErrors(body).token ?? [];
  return messages.some((message) => /attempts/i.test(message)) ? 'tentativas' : 'codigo';
}

/** Why the API refused a new password and its code, from a 400's body. */
export function passwordRefusal(body: unknown): Exclude<PasswordResult, 'feito'> {
  const errors = fieldErrors(body);
  if (!errors.token && (errors.password || errors.password_confirmation)) return 'senha';
  return codeRefusal(body);
}

/** Why the API refused a new e-mail, from a 400's body. */
export function emailChangeRefusal(body: unknown): 'em-uso' | 'invalido' {
  const messages = fieldErrors(body).new_email ?? [];
  return messages.some((message) => message.includes('in use')) ? 'em-uso' : 'invalido';
}

/** What the pages say about a refused code. */
export const CODE_MESSAGES: Record<CodeRefusal, string> = {
  codigo: 'Código incorreto ou expirado. Confira o e-mail ou peça um novo código.',
  tentativas: 'Esse código já teve tentativas demais. Peça um novo.',
};

/** What the pages say when the API holds new codes back. */
export const LIMIT_MESSAGE = 'Muitos códigos pedidos. Tente de novo em alguns minutos.';
