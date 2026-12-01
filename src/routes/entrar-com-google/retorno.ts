// GET /entrar-com-google/retorno — where the API sends the browser back from
// Google: with `code` to trade for the member's tokens, or with `error`
// (`access_denied` when the visitor said no, `google_auth_failed` otherwise).
// A new account (or one that never made its username) goes on to make its
// username; everyone else to their home.
import type { APIEvent } from 'filesystem-routing/api';

import { finishGoogleSignIn } from '../../server/backend';
import { redirectTo } from '../../server/redirect';

export async function GET(event: APIEvent) {
  const query = new URL(event.request.url).searchParams;
  let result;
  try {
    result = await finishGoogleSignIn(query.get('code'));
  } catch (error) {
    console.error('google: could not finish the sign-in', error);
    result = 'recusado' as const;
  }

  if (result === 'entrou') return redirectTo('/inicio');
  if (result === 'nome-de-usuario') return redirectTo('/nome-de-usuario');
  const cancelled = query.get('error') === 'access_denied';
  return redirectTo(`/entrar?erro=${cancelled ? 'google-cancelado' : 'google'}`);
}
