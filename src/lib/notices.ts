// The Creator's notices: the messages the API keeps between the member and
// the channel (its direct messages), of which the members area shows the
// Creator's side only, with no field to answer. How the API's two shapes of
// a message (REST and the live socket) become a Notice.
//
// Pure, so the server, the page and the unit tests share it.
import type { ApiMessageBroadcast } from './cable';
import type { Notice, NoticeAttachment } from './types';

/** A message as the API's REST routes list it (`GET /direct_messages/…`). */
export type ApiDirectMessage = {
  id: string;
  sender_type: 'DomainUser' | 'CreatorChannel';
  content: string;
  gif_id: string | null;
  /** Unix seconds. */
  created_at: number;
  kind: string;
  asset: { type: NoticeAttachment['type']; play_url: string | null } | null;
};

/** What a message with no words of its own says, by the API's `kind`. */
const KIND_TEXT: Record<string, string> = {
  subscription_gift: 'Você ganhou acesso a todos os cursos de presente.',
  premium_purchase_gift: 'Você ganhou um conteúdo de presente.',
  private_live_invite: 'Convite para uma live particular.',
  private_live_canceled: 'A live particular foi cancelada.',
};

const gifUrl = (id: string) => `https://media.giphy.com/media/${encodeURIComponent(id)}/giphy.gif`;

function notice(fields: {
  id: string;
  sender: string;
  text: string;
  unixSeconds: number;
  kind: string;
  asset?: { type: NoticeAttachment['type']; url: string | null | undefined };
  gifId?: string | null;
}): Notice | null {
  // The member's own messages (sent before the area became read-only, or
  // from elsewhere) are not notices.
  if (fields.sender !== 'CreatorChannel') return null;
  const item: Notice = {
    id: fields.id,
    text: fields.text.trim(),
    sentAt: new Date(fields.unixSeconds * 1000).toISOString(),
  };
  // An attachment still being processed has no URL yet: it shows once it has one.
  if (fields.asset?.url) item.attachment = { type: fields.asset.type, url: fields.asset.url };
  if (fields.gifId) item.gifUrl = gifUrl(fields.gifId);
  if (!item.text && !item.attachment && !item.gifUrl) {
    const text = KIND_TEXT[fields.kind];
    if (!text) return null;
    item.text = text;
  }
  return item;
}

export function fromApiMessage(message: ApiDirectMessage): Notice | null {
  return notice({
    id: message.id,
    sender: message.sender_type,
    text: message.content ?? '',
    unixSeconds: message.created_at,
    kind: message.kind,
    asset: message.asset ? { type: message.asset.type, url: message.asset.play_url } : undefined,
    gifId: message.gif_id,
  });
}

export function fromBroadcast(message: ApiMessageBroadcast): Notice | null {
  return notice({
    id: message.id,
    sender: message.sender_type,
    text: message.message ?? '',
    unixSeconds: Number(message.timestamp),
    kind: message.kind,
    asset: message.asset_type ? { type: message.asset_type, url: message.play_url } : undefined,
    gifId: message.gif_id,
  });
}

/**
 * What was loaded and what arrived since, one notice per id, newest first.
 * Of two copies of a notice, the one in the later list is kept.
 */
export function mergeNotices(...lists: Notice[][]): Notice[] {
  const byId = new Map<string, Notice>();
  for (const list of lists) for (const item of list) byId.set(item.id, item);
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt) || (a.id < b.id ? 1 : -1),
  );
}
