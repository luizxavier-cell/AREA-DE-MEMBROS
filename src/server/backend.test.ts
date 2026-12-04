/**
 * The BFF against a fake API: `fetch` is stubbed, everything else is real —
 * the request event, the session cookie, and the response it ends up on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitEventResponse, createRequestEvent } from '@solidjs/web';
import { provideRequestEvent } from '@solidjs/web/storage';

const CHANNEL = '6f1c1f3e-8f0a-4c55-9d43-2b8f6f0c0a11';
const TOKEN = 'bloom_sk_' + 'x'.repeat(43);

type Call = { url: URL; init: RequestInit };

let calls: Call[];
let answer: (url: URL, init: RequestInit) => Response;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => {
  process.env.SESSION_SECRET = 's'.repeat(32);
  process.env.API_URL = 'http://api.test';
  process.env.CREATOR_CHANNEL_ID = CHANNEL;
  process.env.BLOOM_SPACE_TOKEN = TOKEN;
  calls = [];
  vi.stubGlobal('fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    return answer(url, init);
  });
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ['SESSION_SECRET', 'API_URL', 'CREATOR_CHANNEL_ID', 'BLOOM_SPACE_TOKEN']) {
    delete process.env[key];
  }
});

async function run<T>(request: Request, handler: () => Promise<T>) {
  const event = createRequestEvent(request);
  return provideRequestEvent(event, async () => {
    let result: T | undefined;
    let thrown: unknown;
    try {
      result = await handler();
    } catch (error) {
      thrown = error;
    }
    return { result, thrown, response: commitEventResponse(new Response('ok'), event) };
  });
}

const header = (call: Call, name: string) => new Headers(call.init.headers).get(name);

const tokens = { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 900 };

/** Signs in against the fake API and returns the session cookie for the next request. */
async function signedInCookie() {
  const backend = await import('./backend');
  answer = () => json({ domain_user: { id: 'u1' }, tokens });
  const { response } = await run(
    new Request('http://localhost/_server', { headers: { 'x-forwarded-for': '203.0.113.9' } }),
    () => backend.signIn('ana@email.com', 'segredo123'),
  );
  return response.headers.getSetCookie()[0].split(';')[0];
}

describe('signIn', () => {
  it("signs the channel's domain user in and keeps the tokens in the session cookie", async () => {
    const cookie = await signedInCookie();

    const [call] = calls;
    expect(call.url.href).toBe('http://api.test/domain_users/sign_ins');
    expect(call.init.method).toBe('POST');
    expect(JSON.parse(String(call.init.body))).toEqual({
      domain_user: { creator_channel_id: CHANNEL, email: 'ana@email.com', password: 'segredo123' },
    });
    expect(header(call, 'x-edge-secret')).toBe(TOKEN);
    expect(header(call, 'x-visitor-ip')).toBe('203.0.113.9');
    expect(header(call, 'authorization')).toBeNull();
    expect(cookie).toMatch(/^session=/);
  });

  it('is false when the API refuses the credentials', async () => {
    const backend = await import('./backend');
    answer = () => json({ message: 'Incorrect password' }, 401);
    const { result, response } = await run(new Request('http://localhost/_server'), () =>
      backend.signIn('ana@email.com', 'errada'),
    );
    expect(result).toBe(false);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe('signUp', () => {
  const signUp = async (username = 'ana.souza') => {
    const backend = await import('./backend');
    return run(
      new Request('http://localhost/_server', { headers: { 'x-forwarded-for': '203.0.113.9' } }),
      () => backend.signUp('ana@email.com', username, 'segredo123'),
    );
  };

  it('opens an account on the channel and signs the new member in', async () => {
    answer = () => json({ domain_user: { id: 'u1', username: 'ana.souza' }, tokens }, 201);
    const { result, response } = await signUp();

    expect(result).toBeNull();
    const [call] = calls;
    expect(call.url.href).toBe('http://api.test/domain_users/sign_ups');
    expect(call.init.method).toBe('POST');
    expect(JSON.parse(String(call.init.body))).toEqual({
      domain_user: {
        creator_channel_id: CHANNEL,
        email: 'ana@email.com',
        username: 'ana.souza',
        password: 'segredo123',
        password_confirmation: 'segredo123',
      },
    });
    expect(header(call, 'x-edge-secret')).toBe(TOKEN);
    expect(header(call, 'x-visitor-ip')).toBe('203.0.113.9');
    expect(header(call, 'authorization')).toBeNull();

    // In, with their own username: nothing left to make.
    const session = response.headers.getSetCookie()[0].split(';')[0];
    expect(session).toMatch(/^session=/);
    const lucky = await import('./lucky');
    const next = await run(new Request('http://localhost/', { headers: { cookie: session } }), () =>
      lucky.needsUsername(),
    );
    expect(next.result).toBe(false);
  });

  it('says which fields another account of the channel has, opening nothing', async () => {
    answer = () =>
      json(
        {
          message: 'Invalid params',
          param: 'email',
          errors: { email: ['is already taken'], username: ['is already taken'] },
        },
        400,
      );
    const { result, response } = await signUp();

    expect(result).toEqual({ email: 'em-uso', username: 'em-uso' });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("tells a field the API's rules refuse from one that is taken", async () => {
    answer = () =>
      json(
        {
          message: 'Invalid params',
          param: 'username',
          errors: { username: ['invalid username'], password: ['is too short'] },
        },
        400,
      );
    expect((await signUp()).result).toEqual({ username: 'invalido', password: 'invalida' });
  });

  it('asks to wait when there were too many tries', async () => {
    answer = () => json({ message: 'Too Many Requests', details: 'Try again later.' }, 429);
    expect((await signUp()).result).toEqual({ form: 'limite' });
  });

  it('is refused as a whole when no field explains it', async () => {
    answer = () =>
      json({ message: 'Invalid params', errors: { creator_channel_id: ['not found'] } }, 400);
    expect((await signUp()).result).toEqual({ form: 'recusado' });
  });

  it('does not send a username the rules refuse', async () => {
    const { result } = await signUp('Ana Souza');
    expect(result).toEqual({ username: 'invalido' });
    expect(calls).toEqual([]);
  });
});

describe('courses', () => {
  it("reads every page of the channel's trails and of their videos, as the member", async () => {
    const cookie = await signedInCookie();
    calls = [];
    answer = (url) => {
      if (url.pathname === `/feed/${CHANNEL}/trails`) {
        return json({
          trails: [
            {
              id: 't1',
              title: 'Trilha',
              description: null,
              banner_asset: null,
              published_at: null,
              pricing: null,
            },
          ],
          has_more: false,
          next_cursor: null,
        });
      }
      const first = !url.searchParams.has('cursor');
      return json({
        videos: [
          {
            id: first ? 'v1' : 'v2',
            title: 'Aula',
            description: null,
            asset: {
              id: 'a',
              type: 'Video',
              thumbnail: null,
              duration_in_milliseconds: 1000,
              play_endpoint: '/assets/a',
            },
            video_progress_ms: null,
            video_progress_percentage: null,
            trail_id: 't1',
            trail_position: 1,
            published_at: null,
          },
        ],
        has_more: first,
        next_cursor: first ? 'c2' : null,
      });
    };

    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.listCourses(),
    );

    expect(result?.map((course) => course.id)).toEqual(['t1']);
    expect(result?.[0].modules[0].lessons.map((lesson) => lesson.id)).toEqual(['v1', 'v2']);
    expect(calls[0].url.searchParams.get('sort')).toBe('oldest');
    expect(calls.map((call) => header(call, 'authorization'))).toEqual([
      'Bearer access-1',
      'Bearer access-1',
      'Bearer access-1',
    ]);
  });

  it('sends a member the API no longer knows to the sign-in page', async () => {
    const cookie = await signedInCookie();
    answer = () => json({ message: 'Not authenticated.' }, 401);

    const backend = await import('./backend');
    const { thrown, response } = await run(
      new Request('http://localhost/', { headers: { cookie } }),
      () => backend.listCourses(),
    );

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get('location')).toBe('/entrar');
    expect(response.headers.getSetCookie()[0]).toContain('Max-Age=0');
  });
});

describe('creatorPhotoUrl', () => {
  const read = async () => {
    const backend = await import('./backend');
    return run(new Request('http://localhost/'), () => backend.creatorPhotoUrl());
  };

  it("reads the channel's profile photo from its public page, with no member token", async () => {
    const photo = 'https://cdn.test/public/creators/0199/s_profile.jpg';
    answer = () =>
      json({ id: CHANNEL, public_name: 'Luiz', profile_asset: { id: 'a1', play_url: photo } });

    const { result } = await read();

    expect(result).toBe(photo);
    expect(calls[0].url.href).toBe(`http://api.test/creator_channels/${CHANNEL}`);
    expect(header(calls[0], 'x-edge-secret')).toBe(TOKEN);
    expect(header(calls[0], 'authorization')).toBeNull();
  });

  it('follows the channel: a photo changed there is the one read next', async () => {
    const photoOf = (file: string) =>
      json({ id: CHANNEL, public_name: 'Luiz', profile_asset: { id: 'a1', play_url: file } });
    answer = () => photoOf('https://cdn.test/old/s_profile.jpg');
    await read();
    answer = () => photoOf('https://cdn.test/new/s_profile.jpg');

    expect((await read()).result).toBe('https://cdn.test/new/s_profile.jpg');
  });

  it('is null for a channel without a photo', async () => {
    answer = () =>
      json({
        id: CHANNEL,
        public_name: 'Luiz',
        profile_asset: { color: '#F44336', initial: 'M' },
      });

    expect((await read()).result).toBeNull();
  });
});

describe('readHub', () => {
  const read = async () => {
    const backend = await import('./backend');
    return run(new Request('http://localhost/'), () => backend.readHub());
  };

  it("reads the channel's brand and trails as a visitor, with no member token", async () => {
    answer = (url) =>
      url.pathname === `/creator_channels/${CHANNEL}`
        ? json({
            id: CHANNEL,
            public_name: 'Luiz',
            bio: 'Gestor de tráfego.',
            profile_asset: { id: 'a1', play_url: 'https://cdn.test/p.jpg' },
            banner_asset: { play_url: 'https://cdn.test/b.jpg' },
          })
        : json({
            trails: [
              {
                id: 't1',
                title: 'Trilha',
                description: null,
                banner_asset: null,
                published_at: null,
                videos_count: 12,
                duration_in_milliseconds: 5_400_000,
                pricing: { full_price_cents: 9900 },
              },
            ],
            has_more: false,
            next_cursor: null,
          });

    const { result } = await read();

    expect(result?.mentor).toEqual({
      name: 'Luiz',
      bio: 'Gestor de tráfego.',
      photoUrl: 'https://cdn.test/p.jpg',
    });
    expect(result?.bannerUrl).toBe('https://cdn.test/b.jpg');
    expect(result?.courses).toMatchObject([
      { course: { id: 't1', title: 'Trilha' }, lessonCount: 12, durationSec: 5400 },
    ]);
    expect(calls.map((call) => call.url.pathname).toSorted()).toEqual([
      `/creator_channels/${CHANNEL}`,
      `/feed/${CHANNEL}/trails`,
    ]);
    expect(calls.map((call) => header(call, 'authorization'))).toEqual([null, null]);
  });

  it('answers an empty hub when the API cannot be read, so the page still opens', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    answer = () => json({ message: 'boom' }, 500);

    expect((await read()).result).toEqual({ mentor: null, courses: [] });
    vi.restoreAllMocks();
  });
});

describe('ensureFreshTokens', () => {
  it('trades the refresh token when the access token is about to expire', async () => {
    const cookie = await signedInCookie();
    vi.useFakeTimers({ now: Date.now() + 15 * 60_000, toFake: ['Date'] });
    calls = [];
    answer = () => json({ access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 900 });

    const lucky = await import('./lucky');
    const { result, response } = await run(
      new Request('http://localhost/', { headers: { cookie } }),
      () => lucky.ensureFreshTokens(),
    );
    vi.useRealTimers();

    expect(result).toBe(true);
    expect(calls[0].url.pathname).toBe('/domain_users/tokens');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ refresh_token: 'refresh-1' });
    expect(response.headers.getSetCookie()[0]).toMatch(/^session=/);
  });
});

describe('Google sign-in', () => {
  const PLACEHOLDER = '3f2b8c1e-9d4a-4b7e-8c21-0a9e5f6d7b13';

  /** Starts a sign-in and returns the verifier cookie this browser would carry back. */
  async function start(request = new Request('http://localhost:3000/entrar-com-google')) {
    const backend = await import('./backend');
    answer = () => json({ auth_url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s1' });
    const outcome = await run(request, () => backend.startGoogleSignIn());
    const cookie = outcome.response.headers
      .getSetCookie()
      .find((line) => line.startsWith('google_sign_in='))!;
    return { ...outcome, cookie, verifierCookie: cookie.split(';')[0] };
  }

  async function finish(code: string | null, cookie?: string) {
    const backend = await import('./backend');
    return run(
      new Request(`http://localhost:3000/entrar-com-google/retorno?code=${code}`, {
        headers: cookie ? { cookie } : {},
      }),
      () => backend.finishGoogleSignIn(code),
    );
  }

  it("asks the API for Google's page with a PKCE challenge and a return to this site", async () => {
    const { result, cookie } = await start();

    expect(result).toBe('https://accounts.google.com/o/oauth2/v2/auth?state=s1');
    const [call] = calls;
    expect(call.url.pathname).toBe(`/domain_users/google_auth/${CHANNEL}`);
    expect(call.url.searchParams.get('return_to')).toBe(
      'http://localhost:3000/entrar-com-google/retorno',
    );
    expect(call.url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(header(call, 'authorization')).toBeNull();
    expect(header(call, 'x-edge-secret')).toBe(TOKEN);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Path=/entrar-com-google');
    expect(cookie).toContain('Max-Age=600');
  });

  it('returns to https when the proxy in front says the visitor used it', async () => {
    await start(
      new Request('http://membros.example.com/entrar-com-google', {
        headers: { 'x-forwarded-proto': 'https' },
      }),
    );
    expect(calls[0].url.searchParams.get('return_to')).toBe(
      'https://membros.example.com/entrar-com-google/retorno',
    );
  });

  it('returns to SITE_URL when it is set', async () => {
    process.env.SITE_URL = 'https://cursos.example.com';
    try {
      await start();
    } finally {
      delete process.env.SITE_URL;
    }
    expect(calls[0].url.searchParams.get('return_to')).toBe(
      'https://cursos.example.com/entrar-com-google/retorno',
    );
  });

  it('trades the code with the verifier whose challenge it sent, and signs the member in', async () => {
    const { verifierCookie } = await start();
    const challenge = calls[0].url.searchParams.get('code_challenge');
    calls = [];
    answer = () => json({ domain_user: { id: 'u1', username: 'ana.souza' }, tokens });

    const { result, response } = await finish('handoff-1', verifierCookie);

    expect(result).toBe('entrou');
    const [call] = calls;
    expect(call.url.pathname).toBe('/domain_users/google_auth');
    expect(call.init.method).toBe('POST');
    const body = JSON.parse(String(call.init.body));
    expect(body.google_auth.code).toBe('handoff-1');
    expect(body.google_auth.creator_channel_id).toBe(CHANNEL);
    const { codeChallenge } = await import('./google');
    expect(await codeChallenge(body.google_auth.code_verifier)).toBe(challenge);

    const cookies = response.headers.getSetCookie();
    expect(cookies.find((line) => line.startsWith('session='))).toBeDefined();
    expect(cookies.find((line) => line.startsWith('google_sign_in='))).toContain('Max-Age=0');
  });

  it('sends a new account, with the placeholder username, on to make its own', async () => {
    const { verifierCookie } = await start();
    answer = () => json({ domain_user: { id: 'u1', username: PLACEHOLDER }, tokens });

    const { result, response } = await finish('handoff-1', verifierCookie);
    expect(result).toBe('nome-de-usuario');

    // The next request reads it off the session cookie.
    const session = response.headers
      .getSetCookie()
      .find((line) => line.startsWith('session='))!
      .split(';')[0];
    const lucky = await import('./lucky');
    const next = await run(new Request('http://localhost/', { headers: { cookie: session } }), () =>
      lucky.needsUsername(),
    );
    expect(next.result).toBe(true);
  });

  it('opens nothing for a browser that did not start the sign-in', async () => {
    const { result } = await finish('handoff-1');
    expect(result).toBe('recusado');
    expect(calls.filter((call) => call.url.pathname === '/domain_users/google_auth')).toEqual([]);
  });

  it('is refused when the API refuses the code', async () => {
    const { verifierCookie } = await start();
    answer = () => json({ message: 'is invalid or expired', param: 'code' }, 400);

    const { result, response } = await finish('handoff-1', verifierCookie);
    expect(result).toBe('recusado');
    expect(response.headers.getSetCookie().some((line) => line.startsWith('session='))).toBe(false);
  });
});

describe('username', () => {
  const PLACEHOLDER = '3f2b8c1e-9d4a-4b7e-8c21-0a9e5f6d7b13';

  /** A Google sign-up's session: tokens and the placeholder username. */
  async function newAccountCookie() {
    const backend = await import('./backend');
    answer = () => json({ domain_user: { id: 'u1', username: PLACEHOLDER }, tokens });
    const { response } = await run(new Request('http://localhost/_server'), () =>
      backend.signIn('ana@email.com', 'segredo123'),
    );
    calls = [];
    return response.headers.getSetCookie()[0].split(';')[0];
  }

  it("looks a name up among the channel's members, as a visitor", async () => {
    const backend = await import('./backend');
    answer = () => json({ available: true });
    const { result } = await run(new Request('http://localhost/_server'), () =>
      backend.usernameAvailable('ana.souza'),
    );
    expect(result).toBe(true);
    expect(calls[0].url.pathname).toBe(`/domain_users/check_username/${CHANNEL}/ana.souza`);
    expect(header(calls[0], 'authorization')).toBeNull();
  });

  it('does not ask about a name the rules refuse', async () => {
    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/_server'), () =>
      backend.usernameAvailable('Ana Souza'),
    );
    expect(result).toBe(false);
    expect(calls).toEqual([]);
  });

  it("changes the member's username and stops asking for it", async () => {
    const cookie = await newAccountCookie();
    answer = () => json({ id: 'u1', username: 'ana.souza' });

    const backend = await import('./backend');
    const { result, response } = await run(
      new Request('http://localhost/_server', { headers: { cookie } }),
      () => backend.createUsername('ana.souza'),
    );

    expect(result).toBe('feito');
    expect(calls[0].url.pathname).toBe('/domain_users/me');
    expect(calls[0].init.method).toBe('PUT');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      domain_user: { username: 'ana.souza' },
    });
    expect(header(calls[0], 'authorization')).toBe('Bearer access-1');

    const session = response.headers.getSetCookie()[0].split(';')[0];
    const lucky = await import('./lucky');
    const next = await run(new Request('http://localhost/', { headers: { cookie: session } }), () =>
      lucky.needsUsername(),
    );
    expect(next.result).toBe(false);
  });

  it('says when another member of the channel has the name', async () => {
    const cookie = await newAccountCookie();
    answer = () =>
      json(
        {
          message: 'username is already taken',
          param: 'username',
          errors: { username: ['is already taken'] },
        },
        400,
      );

    const backend = await import('./backend');
    const { result, response } = await run(
      new Request('http://localhost/_server', { headers: { cookie } }),
      () => backend.createUsername('ana.souza'),
    );
    expect(result).toBe('em-uso');
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('keeps asking through a token refresh', async () => {
    const cookie = await newAccountCookie();
    vi.useFakeTimers({ now: Date.now() + 15 * 60_000, toFake: ['Date'] });
    answer = () => json({ access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 900 });

    const lucky = await import('./lucky');
    const { response } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      lucky.ensureFreshTokens(),
    );
    const session = response.headers.getSetCookie()[0].split(';')[0];
    const next = await run(new Request('http://localhost/', { headers: { cookie: session } }), () =>
      lucky.needsUsername(),
    );
    vi.useRealTimers();
    expect(next.result).toBe(true);
  });
});

describe('notices', () => {
  it("reads the thread with the channel, the Creator's side only, newest first", async () => {
    const cookie = await signedInCookie();
    calls = [];
    answer = () =>
      json({
        messages: [
          {
            id: 'm2',
            sender_type: 'CreatorChannel',
            content: 'Mentoria hoje às 20h.',
            gif_id: null,
            created_at: 1_763_550_000,
            kind: 'user',
            asset: null,
          },
          {
            id: 'm1',
            sender_type: 'DomainUser',
            content: 'Oi!',
            gif_id: null,
            created_at: 1_763_540_000,
            kind: 'user',
            asset: null,
          },
        ],
        can_send: true,
        has_more: false,
        next_cursor: null,
      });

    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.readNotices(),
    );

    expect(result?.map((notice) => notice.id)).toEqual(['m2']);
    expect(calls[0].url.pathname).toBe(`/direct_messages/${CHANNEL}/CreatorChannel`);
    expect(calls[0].url.searchParams.get('limit')).toBe('50');
    expect(header(calls[0], 'authorization')).toBe('Bearer access-1');
  });

  it("counts the unread ones from the member's one room, and marks them read", async () => {
    const cookie = await signedInCookie();
    calls = [];
    answer = (url) =>
      url.pathname === '/direct_message_rooms'
        ? json({ rooms: [{ unread_count: 3 }] })
        : new Response(null, { status: 200 });

    const backend = await import('./backend');
    const request = () => new Request('http://localhost/', { headers: { cookie } });
    expect((await run(request(), () => backend.unreadNoticeCount())).result).toBe(3);
    await run(request(), () => backend.markNoticesRead());

    expect(calls[1].url.pathname).toBe(`/direct_messages/${CHANNEL}/CreatorChannel/read`);
    expect(calls[1].init.method).toBe('PUT');
  });

  it("hands the page a socket ticket, never the member's token", async () => {
    const cookie = await signedInCookie();
    answer = () => json({ ticket: 'jwt-ticket' });

    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.noticesTicket(),
    );
    expect(result).toEqual({
      url: 'ws://api.test/cable',
      ticket: 'jwt-ticket',
      channelId: CHANNEL,
    });
  });

  it('has no ticket for a member whose e-mail is not verified', async () => {
    const cookie = await signedInCookie();
    answer = () => json({ message: 'Not allowed.', details: 'Need to verify your email' }, 403);

    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.noticesTicket(),
    );
    expect(result).toBeNull();
  });
});

describe('notifications', () => {
  it("lists the member's notifications with the unseen count, leaving a creator's kinds out", async () => {
    const cookie = await signedInCookie();
    answer = () =>
      json({
        notifications: [
          {
            id: 'n2',
            kind: 'video_published',
            created_at: 1_763_550_000,
            seen: false,
            actor: { id: 'c1', username: 'luiz', type: 'creator_channel', profile_asset: null },
            target: { id: 'v1', type: 'video', title: 'Aula nova', channel_id: CHANNEL },
            comment: null,
          },
          {
            id: 'n1',
            kind: 'new_follower',
            created_at: 1_763_540_000,
            seen: true,
            actor: { id: 'u1', username: 'ana', type: 'domain_user', profile_asset: null },
            target: null,
            comment: null,
          },
        ],
        unread_count: 1,
        has_more: false,
        next_cursor: null,
      });

    const backend = await import('./backend');
    const { result } = await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.readNotifications(),
    );
    expect(result?.unreadCount).toBe(1);
    expect(result?.items.map((item) => [item.id, item.href])).toEqual([['n2', '/abrir/video/v1']]);
  });

  it('marks everything seen', async () => {
    const cookie = await signedInCookie();
    calls = [];
    answer = () => new Response(null, { status: 200 });

    const backend = await import('./backend');
    await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.markNotificationsSeen(),
    );
    expect(calls[0].url.pathname).toBe('/notifications/seen');
    expect(calls[0].init.method).toBe('PUT');
  });

  it('saves the muted kinds, keeping one muted elsewhere that no switch names', async () => {
    const cookie = await signedInCookie();
    calls = [];
    answer = (_url, init) =>
      init.method === 'PUT'
        ? json({ muted_kinds: [] })
        : json({ muted_kinds: ['media_ready', 'live_started'] });

    const backend = await import('./backend');
    await run(new Request('http://localhost/', { headers: { cookie } }), () =>
      backend.saveNotificationSettings(['post_published', 'drop_published']),
    );
    const put = calls.find((call) => call.init.method === 'PUT')!;
    expect(put.url.pathname).toBe('/notifications/preferences');
    expect(JSON.parse(String(put.init.body))).toEqual({
      muted_kinds: ['media_ready', 'post_published', 'drop_published'],
    });
  });

  it("finds the lesson of a notification's video, through its trail", async () => {
    const cookie = await signedInCookie();
    answer = (url) =>
      url.pathname === '/videos/v1'
        ? json({ id: 'v1', trail_id: 't1', asset: {} })
        : json({ id: 'v2', trail_id: null, asset: {} });

    const backend = await import('./backend');
    const request = () => new Request('http://localhost/', { headers: { cookie } });
    expect((await run(request(), () => backend.lessonHref('v1'))).result).toBe(
      '/cursos/t1/aulas/v1',
    );
    expect((await run(request(), () => backend.lessonHref('v2'))).result).toBeNull();
  });
});
