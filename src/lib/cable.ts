// The API's realtime socket (`/cable`, the ActionCable protocol), as far as
// the Avisos page needs it: receiving the Creator's messages as they are
// sent (src/lib/live-notices.ts). Pure.
//
// A socket is opened with a cable ticket, never with the member's access
// token: the BFF asks the API for one (POST /domain_users/cable_tickets),
// good for one connection in the next 60 seconds.

/** What opens one connection to the socket. */
export type CableTicket = { url: string; ticket: string; channelId: string };

/** The subprotocols the socket is opened with: the protocol, and the ticket. */
export const cableProtocols = (ticket: string) => ['actioncable-v1-json', `cable-token.${ticket}`];

/** The member's thread with the channel: the only one a domain user has. */
export const threadIdentifier = (channelId: string) =>
  JSON.stringify({
    channel: 'DirectChatChannel',
    recipient_id: channelId,
    recipient_type: 'CreatorChannel',
  });

export const subscribeFrame = (identifier: string) =>
  JSON.stringify({ command: 'subscribe', identifier });

/** A message as the socket broadcasts it to the thread (not the REST shape). */
export type ApiMessageBroadcast = {
  id: string;
  sender_type: 'DomainUser' | 'CreatorChannel';
  sender_id: string;
  message: string;
  /** Unix seconds, as a string. */
  timestamp: string;
  kind: string;
  asset_type?: 'image' | 'audio' | 'video';
  play_url?: string;
  gif_id?: string;
};

export type CableFrame =
  | { type: 'welcome' | 'ping' | 'disconnect'; message?: unknown }
  | { type: 'confirm_subscription' | 'reject_subscription'; identifier: string }
  | { type?: undefined; identifier: string; message: Record<string, unknown> };

export function parseFrame(data: unknown): CableFrame | null {
  if (typeof data !== 'string') return null;
  try {
    return JSON.parse(data) as CableFrame;
  } catch {
    return null;
  }
}

/** The socket's URL beside an API base URL: `https://api…/` → `wss://api…/cable`. */
export function cableUrl(apiUrl: string): string {
  const url = new URL('cable', apiUrl.endsWith('/') ? apiUrl : `${apiUrl}/`);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}
