import { describe, expect, it } from 'vitest';

import { platform } from './config';
import {
  groupOn,
  mutedKinds,
  toMemberNotification,
  unreadLabel,
  type ApiNotification,
} from './notifications';

const notification = (fields: Partial<ApiNotification> = {}): ApiNotification => ({
  id: 'n1',
  kind: 'video_published',
  created_at: 1_763_550_000,
  seen: false,
  actor: {
    id: 'c1',
    username: 'luizxavier',
    type: 'creator_channel',
    profile_asset: { play_url: 'https://cdn/p.jpg' },
  },
  target: { id: 'v1', type: 'video', title: 'Roteiros que prendem' },
  comment: null,
  ...fields,
});

describe('toMemberNotification', () => {
  it("says what the Creator published, and leads to the video's lesson", () => {
    expect(toMemberNotification(notification())).toEqual({
      id: 'n1',
      text: `${platform.creator.name} publicou uma nova aula`,
      detail: 'Roteiros que prendem',
      href: '/abrir/video/v1',
      createdAt: new Date(1_763_550_000 * 1000).toISOString(),
      seen: false,
      actor: { name: platform.creator.name, photoUrl: 'https://cdn/p.jpg' },
    });
  });

  it('names another member by their username and shows the comment', () => {
    const item = toMemberNotification(
      notification({
        kind: 'comment_liked',
        actor: { id: 'u2', username: 'marina.reis', type: 'domain_user', profile_asset: null },
        comment: { id: 'k1', content: 'Funcionou demais!' },
      }),
    );
    expect(item).toMatchObject({
      text: '@marina.reis curtiu seu comentário',
      detail: 'Funcionou demais!',
      actor: { name: '@marina.reis', photoUrl: undefined },
    });
  });

  it('has no link for what the members area has no page for', () => {
    expect(
      toMemberNotification(
        notification({
          kind: 'live_started',
          target: { id: 'l1', type: 'live_stream', title: 'Ao vivo' },
        }),
      )?.href,
    ).toBeUndefined();
  });

  it("leaves out a creator's kinds", () => {
    expect(toMemberNotification(notification({ kind: 'new_subscriber', target: null }))).toBeNull();
  });
});

describe('unreadLabel', () => {
  it('stops at 99+, as the API stops counting at 100', () => {
    expect(unreadLabel(7)).toBe('7');
    expect(unreadLabel(100)).toBe('99+');
  });
});

describe('notification settings', () => {
  it('mutes every kind of a group turned off', () => {
    expect(mutedKinds(['aulas', 'ao-vivo'])).toEqual([
      'video_published',
      'bud_published',
      'live_started',
    ]);
  });

  it('shows a group on while none of its kinds is muted', () => {
    expect(groupOn('aulas', [])).toBe(true);
    expect(groupOn('aulas', ['bud_published'])).toBe(false);
    expect(groupOn('comentarios', ['video_published'])).toBe(true);
  });
});
