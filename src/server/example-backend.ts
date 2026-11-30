// The stand-in for src/server/backend.ts: the same functions, serving the
// example data in src/lib/mock-data.ts instead of calling the API. Two builds
// swap it in for the real module:
//
// - Storybook (.storybook/vite.config.ts), which has no server to run the BFF.
//   These run in the browser there, so they revalidate the progress
//   themselves, as the server function call does in the app.
// - The demo (VITE_DEMO=true, see vite.config.ts), to show the platform while
//   the API is not ready. These run on the server there, where the server
//   function call revalidates; progress lives in the server's memory, shared
//   by every visitor until it restarts.
import { revalidate as revalidateQuery } from '@solidjs/router';
import { isServer, respond } from '@solidjs/web';

import { platform } from '../lib/config';
import * as data from '../lib/mock-data';
import { lessonKey } from '../lib/progress';
import type { Course, Hub, Progress } from '../lib/types';

/**
 * The example creator's photo. A file in public/, not an image import: on the
 * server (the demo) an import only this module makes never reaches the
 * client's assets, so its URL would lead nowhere.
 */
const CREATOR_PHOTO = '/images/demo-creator.jpg';

let progress = data.initialProgress();
let photoUrl: string | null = CREATOR_PHOTO;

const clone = <T>(value: T): T => structuredClone(value);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Refreshes a query in the browser (Storybook); on the server the server function call does it. */
const revalidate = (key: string) => {
  if (!isServer) revalidateQuery(key);
};

/**
 * Swaps the member's progress, e.g. an empty one for a member who hasn't
 * watched anything yet. No argument restores the seed.
 */
export function seedProgress(next: Progress = data.initialProgress()) {
  progress = clone(next);
  revalidate('progress');
}

/**
 * Swaps the creator's profile photo, e.g. null for a channel without one.
 * No argument restores the example photo.
 */
export function seedCreatorPhoto(next: string | null = CREATOR_PHOTO) {
  photoUrl = next;
  revalidate('creator-photo');
}

export async function creatorPhotoUrl(): Promise<string | null> {
  return photoUrl;
}

/** The example hub: the example creator and every example course. */
export async function readHub(): Promise<Hub> {
  return {
    mentor: {
      name: platform.creator.name,
      bio: data.mentorBio,
      photoUrl: photoUrl ?? undefined,
    },
    courses: clone(data.courses).map((course) => {
      const lessons = course.modules.flatMap((module) => module.lessons);
      return {
        course,
        lessonCount: lessons.length,
        durationSec: lessons.reduce((total, lesson) => total + lesson.durationSec, 0),
      };
    }),
  };
}

export async function listCourses(): Promise<Course[]> {
  return clone(data.courses);
}

export async function findCourse(id: string): Promise<Course | null> {
  return clone(data.courses.find((course) => course.id === id) ?? null);
}

export async function readProgress(): Promise<Progress> {
  return clone(progress);
}

export async function lessonVideoUrl(courseId: string, lessonId: string): Promise<string | null> {
  const course = data.courses.find((item) => item.id === courseId);
  const lessons = course?.modules.flatMap((module) => module.lessons) ?? [];
  return lessons.find((lesson) => lesson.id === lessonId)?.videoUrl ?? null;
}

export async function saveLessonCompleted(courseId: string, lessonId: string, completed: boolean) {
  const key = lessonKey(courseId, lessonId);
  const rest = progress.completed.filter((entry) => entry !== key);
  progress = { ...progress, completed: completed ? [...rest, key] : rest };
  revalidate('progress');
}

export async function recordVisit(courseId: string, lessonId: string) {
  progress = {
    ...progress,
    lastCourseId: courseId,
    lastLesson: { ...progress.lastLesson, [courseId]: lessonId },
  };
  // Quiet, like the real one: nothing on screen changed.
  return respond(null, { revalidate: '' });
}

/** Any password but `mockAuth.wrongPassword` signs in. */
export async function signIn(_email: string, password: string): Promise<boolean> {
  await wait(600);
  return password !== data.mockAuth.wrongPassword;
}

/** Nothing to end: the example data needs no session. */
export async function signOut() {
  return respond(null, { revalidate: '' });
}
