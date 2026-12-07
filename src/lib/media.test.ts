import { describe, expect, it } from 'vitest';

import { isMediaUrlExpired, mediaUrlExpiry, mediaUrlTeaserMs } from './media';

const signed = (exp: string) =>
  `https://media.mybloom.space/videos/a1/playlist.m3u8?scope=videos%2Fa1&exp=${exp}&sig=abc`;

describe('mediaUrlExpiry', () => {
  it('reads when the token ends from its exp, a Unix time in seconds', () => {
    expect(mediaUrlExpiry(signed('1765000000'))).toBe(1_765_000_000_000);
  });

  it('is undefined for a public key, which needs no token, or an exp nobody could sign', () => {
    expect(mediaUrlExpiry('https://media.mybloom.space/public/trails/b1/xxg.jpg')).toBeUndefined();
    expect(mediaUrlExpiry(signed('soon'))).toBeUndefined();
    expect(mediaUrlExpiry('http://[::1')).toBeUndefined();
  });
});

describe('isMediaUrlExpired', () => {
  it('is true from the second the token ends, as the Worker answers 410', () => {
    const url = signed('1765000000');
    expect(isMediaUrlExpired(url, 1_764_999_999_999)).toBe(false);
    expect(isMediaUrlExpired(url, 1_765_000_000_000)).toBe(true);
  });

  it('is never true for a URL without a token', () => {
    expect(
      isMediaUrlExpired('https://media.mybloom.space/public/a.jpg', Number.MAX_SAFE_INTEGER),
    ).toBe(false);
  });
});

describe('mediaUrlTeaserMs', () => {
  it("is where a teaser stops, from the token's max_msec", () => {
    expect(mediaUrlTeaserMs(`${signed('1765000000')}&max_msec=30000`)).toBe(30_000);
  });

  it('is undefined for a URL that plays whole', () => {
    expect(mediaUrlTeaserMs(signed('1765000000'))).toBeUndefined();
    expect(
      mediaUrlTeaserMs('https://media.mybloom.space/public/videos/a1/playlist.m3u8'),
    ).toBeUndefined();
  });
});
