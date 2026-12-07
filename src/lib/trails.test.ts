import { describe, expect, it } from 'vitest';

import {
  COMPLETED_AT_PERCENT,
  toCourse,
  toLesson,
  toProgress,
  type ApiAsset,
  type ApiTrail,
  type ApiVideo,
} from './trails';

const asset = (overrides: Partial<ApiAsset> = {}): ApiAsset => ({
  id: 'asset',
  type: 'Video',
  thumbnail: null,
  duration_in_milliseconds: 754_400,
  play_endpoint: '/assets/asset',
  ...overrides,
});

const trail = (overrides: Partial<ApiTrail> = {}): ApiTrail => ({
  id: 't1',
  title: 'Método Criador',
  description: 'Do zero ao primeiro produto. Em seis semanas.',
  banner_asset: null,
  access_type: 'public',
  published_at: '2026-09-02T12:00:00Z',
  pricing: null,
  ...overrides,
});

const video = (id: string, overrides: Partial<ApiVideo> = {}): ApiVideo => ({
  id,
  title: `Aula ${id}`,
  description: 'Resumo da aula.',
  asset: asset(),
  video_progress_ms: null,
  video_progress_percentage: null,
  trail_id: 't1',
  trail_position: 1,
  published_at: null,
  ...overrides,
});

describe('toCourse', () => {
  it('makes a trail a course with its videos as the lessons of one module', () => {
    const course = toCourse(trail(), [video('v1'), video('v2')]);
    expect(course).toMatchObject({
      id: 't1',
      title: 'Método Criador',
      subtitle: 'Do zero ao primeiro produto.',
      access: 'liberado',
      updatedAt: '2026-09-02T12:00:00Z',
    });
    expect(course.modules).toHaveLength(1);
    expect(course.modules[0].lessons.map((lesson) => lesson.id)).toEqual(['v1', 'v2']);
  });

  it('keeps the same hue and icon for the same trail', () => {
    expect(toCourse(trail(), []).hue).toBe(toCourse(trail(), []).hue);
    expect(toCourse(trail(), []).icon).toBe(toCourse(trail(), []).icon);
  });

  it('is locked when the API offers a price for it', () => {
    expect(toCourse(trail({ pricing: { full_price_cents: 9900 } }), []).access).toBe('bloqueado');
  });

  it('is locked when it is for subscribers and the member has no access', () => {
    const forSubscribers = trail({ access_type: 'subscriber_only' });
    expect(toCourse(forSubscribers, [video('v1')]).access).toBe('bloqueado');
    expect(toCourse(forSubscribers, [video('v1')], true).access).toBe('liberado');
  });

  it('is locked when it is for subscribers, even before it has videos', () => {
    expect(toCourse(trail({ access_type: 'subscriber_only' }), []).access).toBe('bloqueado');
  });

  it('is locked when none of its videos can be played', () => {
    const locked = video('v1', { asset: asset({ play_endpoint: null }) });
    expect(toCourse(trail(), [locked]).access).toBe('bloqueado');
  });

  it('uses the banner image as the cover, or its largest thumbnail', () => {
    const image = asset({ type: 'Image', play_endpoint: 'https://cdn.example/banner.jpg' });
    expect(toCourse(trail({ banner_asset: image }), []).coverUrl).toBe(
      'https://cdn.example/banner.jpg',
    );

    // The trail's own page (GET /trails/:id) sends the image as play_url.
    const detail = asset({ type: 'Image', play_url: 'https://cdn.example/detail.jpg' });
    delete detail.play_endpoint;
    expect(toCourse(trail({ banner_asset: detail }), []).coverUrl).toBe(
      'https://cdn.example/detail.jpg',
    );

    // The API names the smallest size (s.jpg, 160×90): the cover takes the largest.
    const small = asset({
      type: 'image',
      play_endpoint: 'https://media.example/public/trails/b1/s.jpg',
    });
    expect(toCourse(trail({ banner_asset: small }), []).coverUrl).toBe(
      'https://media.example/public/trails/b1/xxg.jpg',
    );
    // A signed one too, keeping its token: the token opens the image's whole folder.
    const signed = asset({
      type: 'image',
      play_endpoint: 'https://media.example/posts/b2/s.jpg?scope=posts%2Fb2&exp=1&sig=x',
    });
    expect(toCourse(trail({ banner_asset: signed }), []).coverUrl).toBe(
      'https://media.example/posts/b2/xxg.jpg?scope=posts%2Fb2&exp=1&sig=x',
    );

    const thumb = asset({ play_endpoint: null, thumbnail: { sources: 'https://cdn.example/t/' } });
    expect(toCourse(trail({ banner_asset: thumb }), []).coverUrl).toBe(
      'https://cdn.example/t/xxg.jpg',
    );
  });
});

describe('toLesson', () => {
  it('takes the duration in seconds and the playable URL when the API signed one', () => {
    expect(toLesson(video('v1'))).toMatchObject({ durationSec: 754, videoUrl: undefined });
    const signed = video('v1', { asset: asset({ play_url: 'https://cdn.example/v1.m3u8?sig=x' }) });
    expect(toLesson(signed).videoUrl).toBe('https://cdn.example/v1.m3u8?sig=x');
  });
});

describe('toProgress', () => {
  const catalog = [
    {
      trail: trail(),
      videos: [
        video('v1', { video_progress_percentage: 100 }),
        video('v2', { video_progress_percentage: COMPLETED_AT_PERCENT - 1 }),
        video('v3'),
      ],
    },
    { trail: trail({ id: 't2' }), videos: [video('w1', { trail_id: 't2' })] },
  ];

  it('counts a video watched to the threshold as a completed lesson', () => {
    expect(toProgress(catalog, []).completed).toEqual(['t1/v1']);
  });

  it('takes the last lesson of each course from the watch history, most recent first', () => {
    const progress = toProgress(catalog, [
      { watched_at: '3', video: video('v2') },
      { watched_at: '2', video: video('w1', { trail_id: 't2' }) },
      { watched_at: '1', video: video('v1') },
      { watched_at: '0', video: video('x1', { trail_id: 'another-channel' }) },
      { watched_at: '0', video: video('loose', { trail_id: null }) },
    ]);
    expect(progress.lastCourseId).toBe('t1');
    expect(progress.lastLesson).toEqual({ t1: 'v2', t2: 'w1' });
  });
});
