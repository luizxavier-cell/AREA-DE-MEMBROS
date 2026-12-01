// GET /abrir/video/:id — where a notification about a video leads (see
// videoHref in src/lib/notifications.ts). The notification names the video
// but not its trail, so this finds the lesson and opens it; a video that is
// no lesson here (or is gone) opens the member's home instead.
import type { APIEvent } from 'filesystem-routing/api';

import { lessonHref } from '../../../server/backend';
import { redirectTo } from '../../../server/redirect';

export async function GET(event: APIEvent) {
  const id = event.params?.id ?? '';
  let href: string | null = null;
  try {
    href = await lessonHref(id);
  } catch (error) {
    console.error('abrir: could not find the lesson of a video', error);
  }
  return redirectTo(href ?? '/inicio');
}
