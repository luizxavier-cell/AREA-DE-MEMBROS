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
  process.env.CHANNEL_API_TOKEN = TOKEN;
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
  for (const key of ['SESSION_SECRET', 'API_URL', 'CREATOR_CHANNEL_ID', 'CHANNEL_API_TOKEN']) {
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
