// What the API's trails and videos look like, and how they become the
// members area's courses and lessons. In this project a trail IS a course:
// its videos are the lessons, in trail order, in a single module.
//
// Pure — no I/O — so the server (src/server/backend.ts) and the unit tests
// share it. Only the fields used here are typed; the API sends more.
import type { Course, CourseIcon, HubCourse, Lesson, Progress } from './types';
import { platform } from './config';

export type ApiAsset = {
  id: string;
  type: string;
  thumbnail: { sources: string | null } | null;
  duration_in_milliseconds: number;
  /** In a listing: the image itself, or the API path that signs a video. Null when locked. */
  play_endpoint?: string | null;
  /** On a detail page (`GET /videos/:id`): the playable URL itself. Null when locked. */
  play_url?: string | null;
};

/** Who a trail is for. A `subscriber_only` trail is what the lifetime access unlocks. */
export type ApiTrailAccess = 'public' | 'subscriber_only' | 'premium_purchase' | 'follower';

export type ApiTrail = {
  id: string;
  title: string;
  description: string | null;
  banner_asset: ApiAsset | null;
  access_type: ApiTrailAccess;
  published_at: string | null;
  /** In the feed: how many videos the trail has, and what they run together. */
  videos_count?: number;
  duration_in_milliseconds?: number;
  /**
   * A `premium_purchase` trail's price to a viewer without it; null when the
   * member has it, and always for every other kind of trail.
   */
  pricing: object | null;
};

export type ApiVideo = {
  id: string;
  title: string;
  description: string | null;
  asset: ApiAsset;
  video_progress_ms: number | null;
  video_progress_percentage: number | null;
  trail_id: string | null;
  trail_position: number | null;
  published_at: string | null;
};

/** A page of a cursor-paginated listing. */
export type ApiPage<K extends string, T> = Record<K, T[]> & {
  has_more: boolean;
  next_cursor: string | null;
  /**
   * In the trails feed and a trail's videos: whether the member has the
   * channel's access, which opens every `subscriber_only` trail.
   */
  has_active_subscription?: boolean;
};

export type ApiWatchHistoryEntry = { watched_at: string; video?: ApiVideo };

/** A video watched this far (percent) counts as a completed lesson. */
export const COMPLETED_AT_PERCENT = 90;

/** Banner sizes the API generates; the largest one makes the cover. */
const BANNER_FILE = 'xxg.jpg';

const ICONS: CourseIcon[] = [
  'sparkles',
  'rocket',
  'clapperboard',
  'fingerprint',
  'radio',
  'gift',
  'badge-check',
  'briefcase',
  'camera',
];

/** A stable number from an id, so a trail keeps its hue and icon across visits. */
function hash(id: string) {
  let value = 0;
  for (const char of id) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/**
 * One size of a banner, beside the others in its folder: `…/<uuid>/s.jpg`,
 * 160×90, up to BANNER_FILE. A trail's banner is public (`public/trails/…`);
 * were one signed, its token opens the whole folder (src/lib/media.ts), so
 * the query stays as it is.
 */
const BANNER_SIZE = /\/(?:s|m|g|xg|xxg)\.jpg(?=\?|$)/;

/**
 * The trail's cover: its banner_asset. A listing (the feed) names the image
 * in `play_endpoint`, the trail's own page (`GET /trails/:id`) in
 * `play_url`, at its smallest size (s.jpg), so the cover takes the largest
 * one of the same folder. Without either URL, its largest thumbnail.
 */
function coverUrl(asset: ApiAsset | null): string | undefined {
  if (!asset) return undefined;
  const image = asset.play_url ?? asset.play_endpoint;
  if (image?.startsWith('http')) return image.replace(BANNER_SIZE, `/${BANNER_FILE}`);
  const base = asset.thumbnail?.sources;
  return base ? `${base.replace(/\/$/, '')}/${BANNER_FILE}` : undefined;
}

/** The first sentence of a description, for the line under the title. */
function firstSentence(text: string) {
  const match = /^.*?[.!?](\s|$)/s.exec(text);
  return (match ? match[0] : text).trim();
}

export function toLesson(video: ApiVideo): Lesson {
  return {
    id: video.id,
    title: video.title,
    kind: 'video',
    durationSec: Math.round((video.asset.duration_in_milliseconds ?? 0) / 1000),
    summary: video.description ?? '',
    // A listing carries no playable URL: the lesson page asks for it
    // (`GET /videos/:id`), signed for three hours.
    videoUrl: video.asset.play_url ?? undefined,
  };
}

/**
 * A trail as a course. `unlocked` says whether the member has the channel's
 * access (the listing's `has_active_subscription`): a `subscriber_only`
 * trail is locked without it, a trail with a price is locked until bought,
 * and so is one whose videos the API lets none play.
 */
export function toCourse(trail: ApiTrail, videos: ApiVideo[], unlocked = false): Course {
  const description = trail.description?.trim() ?? '';
  const seed = hash(trail.id);
  const locked =
    (trail.access_type === 'subscriber_only' && !unlocked) ||
    trail.pricing !== null ||
    (videos.length > 0 && videos.every((video) => !video.asset.play_endpoint));

  return {
    id: trail.id,
    title: trail.title,
    subtitle: firstSentence(description),
    description,
    category: 'Trilha',
    level: 'Todos os níveis',
    instructor: platform.creator.name,
    hue: seed % 360,
    icon: ICONS[seed % ICONS.length],
    coverUrl: coverUrl(trail.banner_asset),
    access: locked ? 'bloqueado' : 'liberado',
    outcomes: [],
    updatedAt: trail.published_at ?? new Date(0).toISOString(),
    modules: [{ id: 'aulas', title: 'Aulas', lessons: videos.map(toLesson) }],
  };
}

/** A trail as the landing page lists it: read from the feed alone, without its videos. */
export function toHubCourse(trail: ApiTrail): HubCourse {
  return {
    // A visitor's view: who has access is not the landing page's business.
    course: toCourse(trail, []),
    lessonCount: trail.videos_count ?? 0,
    durationSec: Math.round((trail.duration_in_milliseconds ?? 0) / 1000),
  };
}

/**
 * The member's progress, from what the API says of each video and the watch
 * history (most recent first): a lesson is done once watched to
 * COMPLETED_AT_PERCENT, and the last lesson of a course is the most recent
 * of its videos in the history.
 */
export function toProgress(
  catalog: { trail: ApiTrail; videos: ApiVideo[] }[],
  history: ApiWatchHistoryEntry[],
): Progress {
  const completed: string[] = [];
  for (const { trail, videos } of catalog) {
    for (const video of videos) {
      if ((video.video_progress_percentage ?? 0) >= COMPLETED_AT_PERCENT) {
        completed.push(`${trail.id}/${video.id}`);
      }
    }
  }

  const trails = new Set(catalog.map(({ trail }) => trail.id));
  const lastLesson: Record<string, string> = {};
  let lastCourseId: string | undefined;
  for (const { video } of history) {
    const trailId = video?.trail_id;
    if (!video || !trailId || !trails.has(trailId) || lastLesson[trailId]) continue;
    lastLesson[trailId] = video.id;
    lastCourseId ??= trailId;
  }

  return { completed, lastLesson, lastCourseId };
}
