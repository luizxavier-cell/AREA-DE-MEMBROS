import { describe, expect, it } from 'vitest';

import { cableUrl } from './cable';
import { fromApiMessage, fromBroadcast, mergeNotices, type ApiDirectMessage } from './notices';

const SENT = 1_763_550_000; // 2025-11-19T11:00:00Z

const rest = (fields: Partial<ApiDirectMessage> = {}): ApiDirectMessage => ({
  id: 'm1',
  sender_type: 'CreatorChannel',
  content: 'Mentoria hoje às 20h.',
  gif_id: null,
  created_at: SENT,
  kind: 'user',
  asset: null,
  ...fields,
});

describe('fromApiMessage', () => {
  it("makes a notice of the Creator's message", () => {
    expect(fromApiMessage(rest())).toEqual({
      id: 'm1',
      text: 'Mentoria hoje às 20h.',
      sentAt: new Date(SENT * 1000).toISOString(),
    });
  });

  it("leaves the member's own messages out", () => {
    expect(fromApiMessage(rest({ sender_type: 'DomainUser' }))).toBeNull();
  });

  it('brings the attachment once it can be played', () => {
    expect(
      fromApiMessage(
        rest({ content: '', asset: { type: 'audio', play_url: 'https://cdn/a.m4a' } }),
      ),
    ).toMatchObject({ text: '', attachment: { type: 'audio', url: 'https://cdn/a.m4a' } });
    // Still being processed: nothing to show yet.
    expect(
      fromApiMessage(rest({ content: '', asset: { type: 'image', play_url: null } })),
    ).toBeNull();
  });

  it('shows a GIF as the whole notice', () => {
    expect(fromApiMessage(rest({ content: '', gif_id: 'abc' }))?.gifUrl).toBe(
      'https://media.giphy.com/media/abc/giphy.gif',
    );
  });

  it('says what a message with no words of its own is', () => {
    expect(fromApiMessage(rest({ content: '', kind: 'subscription_gift' }))?.text).toBe(
      'Você ganhou acesso a todos os cursos de presente.',
    );
  });
});

describe('fromBroadcast', () => {
  it('reads the socket shape: `message`, and the time as a string', () => {
    expect(
      fromBroadcast({
        id: 'm2',
        sender_type: 'CreatorChannel',
        sender_id: 'c1',
        message: 'Nova aula no ar!',
        timestamp: String(SENT),
        kind: 'user',
      }),
    ).toEqual({ id: 'm2', text: 'Nova aula no ar!', sentAt: new Date(SENT * 1000).toISOString() });
  });
});

describe('mergeNotices', () => {
  it('keeps one notice per id, newest first', () => {
    const older = { id: 'a', text: 'a', sentAt: '2026-11-01T10:00:00Z' };
    const newer = { id: 'b', text: 'b', sentAt: '2026-11-02T10:00:00Z' };
    expect(mergeNotices([older, newer], [newer]).map((item) => item.id)).toEqual(['b', 'a']);
  });

  it('keeps the copy in the later list, so a re-read replaces an expired URL', () => {
    const sentAt = '2026-11-01T10:00:00Z';
    const image = (url: string) => ({
      id: 'a',
      text: '',
      sentAt,
      attachment: { type: 'image' as const, url },
    });
    expect(mergeNotices([image('old')], [image('new')])[0].attachment?.url).toBe('new');
  });
});

describe('cableUrl', () => {
  it("is the API's socket, in ws or wss as the API is in http or https", () => {
    expect(cableUrl('https://api.example.com/')).toBe('wss://api.example.com/cable');
    expect(cableUrl('http://localhost:4000')).toBe('ws://localhost:4000/cable');
  });
});
