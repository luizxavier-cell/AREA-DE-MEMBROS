// GET /entrar-com-google — where "Entrar com Google" on the sign-in page
// leads. Asks the API for Google's page (keeping this browser's PKCE
// verifier) and sends the browser there. Google returns it, through the API,
// to ./retorno.ts.
import { startGoogleSignIn } from '../../server/backend';
import { redirectTo } from '../../server/redirect';

export async function GET() {
  try {
    return redirectTo(await startGoogleSignIn());
  } catch (error) {
    console.error('google: could not start the sign-in', error);
    return redirectTo('/entrar?erro=google');
  }
}
