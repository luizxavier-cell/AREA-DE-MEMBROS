// A domain user's username, by the API's rules (api_lucky's
// `RegisterValidations.valid_username?` and `USERNAME_SIZE`), so the form
// says what is wrong before the API is asked. The API checks again: these
// only spare the member a round trip.
//
// Pure, so the page and the server share it.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

/** Names the API keeps for itself (`RegisterValidations::USERNAME_BLACKLIST`). */
const RESERVED = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'support',
  'help',
  'contact',
  'api',
  'www',
  'mail',
  'email',
  'security',
  'billing',
  'payments',
  'staff',
  'team',
  'official',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The username an account opened by a Google sign-in gets: a random UUID,
 * which the API sets because it has no name to take. The member makes their
 * own the first time they come in (`/nome-de-usuario`).
 */
export function isPlaceholderUsername(username: string | null | undefined): boolean {
  return !!username && UUID.test(username);
}

/** What is wrong with a username, in the member's words; null when the API will take it. */
export function usernameProblem(username: string): string | null {
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    return `Use de ${USERNAME_MIN} a ${USERNAME_MAX} caracteres.`;
  }
  if (!/^[a-z0-9._]+$/.test(username)) {
    return 'Use só letras minúsculas sem acento, números, ponto e sublinhado.';
  }
  if (!/^[a-z0-9]/.test(username) || !/[a-z0-9]$/.test(username)) {
    return 'Comece e termine com uma letra ou um número.';
  }
  if (/[._]{2}/.test(username)) return 'Não use ponto ou sublinhado duas vezes seguidas.';
  if (RESERVED.has(username)) return 'Esse nome é reservado. Escolha outro.';
  return null;
}
