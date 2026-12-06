import { useLocation } from '@solidjs/router';
import { Show, createMemo } from 'solid-js';
import { MailWarning } from 'lucide';

import { deletionDate } from '../lib/account';
import { getMember } from '../lib/api';
import { cn, formatDate } from '../lib/utils';
import { paths } from '../router';
import { buttonVariants } from './ui/button';
import { Icon } from './ui/icon';

/**
 * Over every page of the members area while the member's e-mail is
 * unconfirmed: the date from which the API deletes such an account, and two
 * ways into Minha conta. One confirms the e-mail; the other changes it, for
 * whoever typed it wrong or can no longer open it, so that no one is left
 * waiting for a code that will never arrive. Not on Minha conta itself,
 * which says the same there.
 */
export function UnconfirmedEmailBanner() {
  const member = createMemo(() => getMember());
  const location = useLocation();
  const account = String(paths.conta());
  const until = () => formatDate(deletionDate(member().memberSince));

  return (
    <Show when={!member().emailVerified && location.pathname !== account}>
      <section
        aria-labelledby="email-nao-confirmado"
        class="border-b border-destructive/30 bg-destructive/10 px-4 py-3 sm:px-6 lg:px-12"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Icon icon={MailWarning} class="size-5 shrink-0 text-destructive" />
          <p id="email-nao-confirmado" class="min-w-0 flex-1 basis-56 text-sm">
            <span class="font-medium">Confirme seu e-mail até {until()}.</span> Sem a confirmação, a
            sua conta é apagada nessa data.
          </p>
          <div class="flex gap-2 max-sm:w-full">
            <a
              href={`${account}?email=trocar`}
              class={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'max-sm:flex-1')}
            >
              Trocar e-mail
            </a>
            <a href={account} class={cn(buttonVariants({ size: 'sm' }), 'max-sm:flex-1')}>
              Confirmar e-mail
            </a>
          </div>
        </div>
      </section>
    </Show>
  );
}
