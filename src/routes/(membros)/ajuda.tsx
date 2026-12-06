import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { For, createMemo } from 'solid-js';

import { PageHeader } from '../../components/site-header';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../../components/ui/accordion';
import { getFaqs } from '../../lib/api';
import { platform } from '../../lib/config';

export const route = {
  preload: () => void getFaqs(),
} satisfies RouteDefinition;

export default function HelpPage() {
  const faqs = createMemo(() => getFaqs());

  return (
    <>
      <Title>{`Ajuda · ${platform.name}`}</Title>

      <div class="flex flex-1 flex-col gap-6 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-10">
        <PageHeader
          title="Central de ajuda"
          description="Respostas rápidas para as dúvidas mais comuns."
        />

        <section aria-labelledby="perguntas" class="max-w-3xl space-y-4">
          <h2 id="perguntas" class="sr-only">
            Perguntas frequentes
          </h2>
          <Accordion class="rounded-xl border bg-card px-5">
            <For each={faqs()}>
              {(faq, index) => (
                <AccordionItem name="faq" open={index() === 0}>
                  <AccordionTrigger>{faq.question}</AccordionTrigger>
                  <AccordionContent class="text-muted-foreground">{faq.answer}</AccordionContent>
                </AccordionItem>
              )}
            </For>
          </Accordion>
        </section>
      </div>
    </>
  );
}
