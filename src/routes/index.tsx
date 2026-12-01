import { Meta, Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { createMemo } from 'solid-js';

import { Landing } from '../components/landing';
import { getHub } from '../lib/api';
import { platform } from '../lib/config';

// The landing page, at the root: what a visitor without a session sees. A
// signed-in member who opens it goes to their home (src/middleware.ts).
export const route = {
  preload: () => void getHub(),
} satisfies RouteDefinition;

const DESCRIPTION = `A ${platform.name} reúne em um só lugar todo o conhecimento que você precisa pra dominar do básico ao avançado sobre TikTok Ads e Meta Ads.`;

export default function LandingPage() {
  const hub = createMemo(() => getHub());

  return (
    <>
      <Title>{`${platform.name} · TikTok Ads e Meta Ads do básico ao avançado`}</Title>
      <Meta name="description" content={DESCRIPTION} />
      <Meta property="og:title" content={platform.name} />
      <Meta property="og:description" content={DESCRIPTION} />
      <Landing hub={hub()} checkoutUrl={platform.checkoutUrl} />
    </>
  );
}
