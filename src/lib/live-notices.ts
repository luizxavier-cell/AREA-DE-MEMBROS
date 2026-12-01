// The Avisos page's live feed: a receive-only connection from the browser to
// the API's socket, opened with a ticket the BFF asks for (good for one
// connection in the next 60 seconds; never the member's access token), so
// a notice the Creator sends shows while the page is open. The member never
// sends anything on it.
//
// The socket replays nothing it missed, so after a reconnection the page
// reads the notices again (`onReconnect`). Each connection needs a new
// ticket; a failed one is retried later and later, up to every 30 s.
import {
  cableProtocols,
  parseFrame,
  subscribeFrame,
  threadIdentifier,
  type ApiMessageBroadcast,
  type CableTicket,
} from './cable';

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

export type LiveNoticesOptions = {
  /** A ticket from the BFF; null when there is no socket to open (demo, Storybook). */
  ticket: () => Promise<CableTicket | null>;
  onMessage: (message: ApiMessageBroadcast) => void;
  /** A connection came back after a drop: what was sent meanwhile is not replayed. */
  onReconnect: () => void;
};

/** Opens the live feed; the function it answers closes it for good. */
export function connectLiveNotices(options: LiveNoticesOptions): () => void {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let connectedBefore = false;
  let stopped = false;

  async function connect() {
    let ticket: CableTicket | null;
    try {
      ticket = await options.ticket();
    } catch {
      return retry();
    }
    if (stopped || !ticket) return;

    const thread = threadIdentifier(ticket.channelId);
    const next = new WebSocket(ticket.url, cableProtocols(ticket.ticket));
    socket = next;
    next.addEventListener('message', (event) => {
      const frame = parseFrame(event.data);
      if (!frame) return;
      if (frame.type === 'welcome') {
        next.send(subscribeFrame(thread));
      } else if (frame.type === 'confirm_subscription' && frame.identifier === thread) {
        failures = 0;
        if (connectedBefore) options.onReconnect();
        connectedBefore = true;
      } else if (frame.type === undefined && 'message' in frame && frame.identifier === thread) {
        options.onMessage(frame.message as unknown as ApiMessageBroadcast);
      }
    });
    next.addEventListener('close', () => {
      if (socket === next) retry();
    });
  }

  function retry() {
    if (stopped) return;
    const wait = BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)];
    failures++;
    timer = setTimeout(() => void connect(), wait);
  }

  void connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    const open = socket;
    socket = undefined;
    open?.close();
  };
}
