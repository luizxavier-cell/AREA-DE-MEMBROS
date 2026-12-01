/**
 * The live feed against a fake socket: the frames it sends, what it hands
 * the page, and how it comes back after a drop.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { threadIdentifier, type CableTicket } from './cable';
import { connectLiveNotices } from './live-notices';

class FakeSocket extends EventTarget {
  static all: FakeSocket[] = [];
  sent: unknown[] = [];
  closed = false;
  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    super();
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
  }
  /** A frame from the API. */
  receive(frame: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(frame) }));
  }
  drop() {
    this.dispatchEvent(new Event('close'));
  }
}

const CHANNEL = '6f1c1f3e-8f0a-4c55-9d43-2b8f6f0c0a11';
const thread = threadIdentifier(CHANNEL);
let tickets: number;
const ticket = async (): Promise<CableTicket> => ({
  url: 'wss://api.test/cable',
  ticket: `t${++tickets}`,
  channelId: CHANNEL,
});

beforeEach(() => {
  FakeSocket.all = [];
  tickets = 0;
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('connectLiveNotices', () => {
  it('opens the socket with a ticket, subscribes to the thread and hands over what arrives', async () => {
    const onMessage = vi.fn();
    const stop = connectLiveNotices({ ticket, onMessage, onReconnect: vi.fn() });
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));

    const [socket] = FakeSocket.all;
    expect(socket.protocols).toEqual(['actioncable-v1-json', 'cable-token.t1']);
    socket.receive({ type: 'welcome' });
    expect(socket.sent).toEqual([{ command: 'subscribe', identifier: thread }]);

    socket.receive({ type: 'confirm_subscription', identifier: thread });
    socket.receive({ type: 'ping', message: 1 });
    const message = { id: 'm1', sender_type: 'CreatorChannel', message: 'Oi', timestamp: '1' };
    socket.receive({ identifier: thread, message });
    expect(onMessage).toHaveBeenCalledWith(message);

    stop();
    expect(socket.closed).toBe(true);
  });

  it('comes back with a new ticket after a drop, and asks the page to read again', async () => {
    const onReconnect = vi.fn();
    connectLiveNotices({ ticket, onMessage: vi.fn(), onReconnect });
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
    FakeSocket.all[0].receive({ type: 'confirm_subscription', identifier: thread });

    FakeSocket.all[0].drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(FakeSocket.all[1].protocols[1]).toBe('cable-token.t2');

    expect(onReconnect).not.toHaveBeenCalled();
    FakeSocket.all[1].receive({ type: 'confirm_subscription', identifier: thread });
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('opens nothing without a ticket (the demo, an unverified e-mail)', async () => {
    connectLiveNotices({ ticket: async () => null, onMessage: vi.fn(), onReconnect: vi.fn() });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.all).toHaveLength(0);
  });
});
