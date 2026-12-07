// What the members area has to know of the URLs the API hands out for media.
// Every picture, audio and video is read from the r2-cdn Worker (production:
// media.mybloom.space), which serves a key under `public/` to anyone and every
// other one only with the media token in its query: `scope` (the directory it
// opens), `exp` (when it ends, a Unix time three hours after the API signed
// it), `sig`, and `max_msec` for a teaser. Past `exp` the Worker answers 410,
// and the URL has to be asked of the API again. Pure, like src/lib/trails.ts.

/** A whole number the token carries in the URL's query, or undefined. */
function tokenNumber(url: string, name: string): number | undefined {
  let value: string | null;
  try {
    value = new URL(url, 'http://localhost').searchParams.get(name);
  } catch {
    return undefined;
  }
  return value && /^\d+$/.test(value) ? Number(value) : undefined;
}

/** When a media URL stops opening, in milliseconds; undefined for one without a token. */
export function mediaUrlExpiry(url: string): number | undefined {
  const exp = tokenNumber(url, 'exp');
  return exp === undefined ? undefined : exp * 1000;
}

/** Whether a media URL's token has ended, so the Worker refuses it (410). */
export function isMediaUrlExpired(url: string, now = Date.now()): boolean {
  const expiry = mediaUrlExpiry(url);
  return expiry !== undefined && now >= expiry;
}

/**
 * Where a teaser stops, in milliseconds of the video: the creator lets a
 * member without access watch that much, and the API signs the URL with it
 * (`max_msec`). The Worker cuts the playlist at the end of the segment it
 * falls in, so the exact instant is the player's to stop at. Undefined for
 * a URL that plays whole.
 */
export function mediaUrlTeaserMs(url: string): number | undefined {
  return tokenNumber(url, 'max_msec');
}

/**
 * The shortest wait between two renewals of the same media: what fails again
 * this soon after one is not a token that ended, and asking again would loop.
 */
export const MEDIA_RENEWAL_INTERVAL_MS = 60_000;
