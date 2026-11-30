// Storybook's stand-in for src/server/backend.ts (swapped in by
// .storybook/vite.config.ts): Storybook has no server to run the BFF, so the
// same functions serve the example data in src/lib/mock-data.ts. Progress
// lives in memory until the story reloads. These run in the browser, so they
// revalidate the progress themselves, as the server function call does in the app.
import { revalidate } from '@solidjs/router';

import creatorPhoto from '../assets/auth-panel.jpg?w=160&h=160&fit=cover&format=jpg&as=picture';
import { platform } from '../lib/config';
import * as data from '../lib/mock-data';
import { lessonKey } from '../lib/progress';
import type { Course, Hub, Progress } from '../lib/types';

let progress = data.initialProgress();
let photoUrl: string | null = creatorPhoto.img.src;

const clone = <T>(value: T): T => structuredClone(value);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
export function seedCreatorPhoto(next: string | null = creatorPhoto.img.src) {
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
  return null;
}

/** Any password but `mockAuth.wrongPassword` signs in. */
export async function signIn(_email: string, password: string): Promise<boolean> {
  await wait(600);
  return password !== data.mockAuth.wrongPassword;
}

export async function signOut() {
  return null;
}
