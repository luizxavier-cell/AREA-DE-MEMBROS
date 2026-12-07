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

import examplePixQr from '../assets/demo-pix-qr.svg';
import type {
  CodeResult,
  CodeSent,
  EmailChangeSent,
  PasswordResult,
  VerificationSent,
} from '../lib/account';
import { platform } from '../lib/config';
import * as data from '../lib/mock-data';
import { lessonKey } from '../lib/progress';
import type { CableTicket } from '../lib/cable';
import { LIFETIME_MONTHS, termTotalCents } from '../lib/checkout';
import { NOTIFICATION_GROUPS } from '../lib/notifications';
import type {
  Course,
  Hub,
  Member,
  MemberNotification,
  Notice,
  NotificationSettings,
  Notifications,
  Offer,
  PixStart,
  PixStatus,
  Progress,
} from '../lib/types';
import { usernameProblem } from '../lib/username';
import type { GoogleSignIn, SignUpErrors, UsernameResult } from './backend';

let member: Member = structuredClone(data.member);
/** The address an e-mail change sent its code to. */
let pendingEmail: string | null = null;
let progress = data.initialProgress();
let courses: Course[] = structuredClone(data.courses);
let photoUrl: string | null = data.creatorPhoto;
let notices: Notice[] = structuredClone(data.notices);
let unreadNotices = 2;
let notifications: MemberNotification[] = structuredClone(data.notifications);
let muted: string[] = [];

const clone = <T>(value: T): T => structuredClone(value);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * An answer that refreshes nothing. On the server (the demo) the server
 * function call would refresh every query otherwise; in the browser
 * (Storybook) these functions are called directly, so the plain value.
 */
const quiet = <T>(value: T): T => (isServer ? respond(value, { revalidate: '' }) : value);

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
 * Swaps the member's courses, e.g. trails published before their videos.
 * No argument restores the example courses.
 */
export function seedCourses(next: Course[] = data.courses) {
  courses = clone(next);
  revalidate('courses');
  revalidate('course');
}

/**
 * Swaps the creator's profile photo, e.g. null for a channel without one.
 * No argument restores the example photo.
 */
export function seedCreatorPhoto(next: string | null = data.creatorPhoto) {
  photoUrl = next;
  revalidate('creator-photo');
}

/**
 * Swaps the member's account, e.g. one whose e-mail is not confirmed yet.
 * No argument restores the example member.
 */
export function seedMember(next: Member = data.member) {
  member = clone(next);
  pendingEmail = null;
  revalidate('member');
}

export async function readMember(): Promise<Member> {
  return clone(member);
}

const rightCode = (code: string) => code === data.mockAuth.code;

/** No e-mail is sent: every code is `mockAuth.code`. */
export async function requestPasswordReset(_email: string): Promise<CodeSent> {
  await wait(400);
  return 'enviado';
}

export async function resetPassword(code: string, _password: string): Promise<PasswordResult> {
  await wait(400);
  return rightCode(code) ? 'feito' : 'codigo';
}

export async function sendPasswordCode(): Promise<CodeSent> {
  await wait(400);
  return 'enviado';
}

export async function changePassword(code: string, _password: string): Promise<PasswordResult> {
  await wait(400);
  return rightCode(code) ? 'feito' : 'codigo';
}

export async function sendVerificationCode(): Promise<VerificationSent> {
  await wait(400);
  return member.emailVerified ? 'confirmado' : 'enviado';
}

export async function verifyEmail(code: string): Promise<CodeResult> {
  await wait(400);
  if (!rightCode(code)) return 'codigo';
  member = { ...member, emailVerified: true };
  revalidate('member');
  return 'feito';
}

/** Any address but `mockAuth.takenEmail` (the member's own) takes the code. */
export async function requestEmailChange(email: string): Promise<EmailChangeSent> {
  await wait(400);
  if (email === data.mockAuth.takenEmail || email === member.email) return 'em-uso';
  pendingEmail = email;
  return 'enviado';
}

/** Moves the e-mail at once; the example data has no session to end. */
export async function confirmEmailChange(code: string): Promise<CodeResult> {
  await wait(400);
  if (!pendingEmail || !rightCode(code)) return 'codigo';
  member = { ...member, email: pendingEmail, emailVerified: true };
  pendingEmail = null;
  return 'feito';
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
  return clone(courses);
}

export async function findCourse(id: string): Promise<Course | null> {
  return clone(courses.find((course) => course.id === id) ?? null);
}

export async function readProgress(): Promise<Progress> {
  return clone(progress);
}

/** How much of a locked lesson's video the example creator lets a member watch. */
export const EXAMPLE_TEASER_MS = 3_000;

/**
 * As the API signs it: the whole video in a course the member has, and in a
 * locked one only its teaser (`max_msec`), which the player stops at.
 */
export async function lessonVideoUrl(courseId: string, lessonId: string): Promise<string | null> {
  const course = courses.find((item) => item.id === courseId);
  const lessons = course?.modules.flatMap((module) => module.lessons) ?? [];
  const url = lessons.find((lesson) => lesson.id === lessonId)?.videoUrl ?? null;
  if (!url || course?.access !== 'bloqueado') return url;
  return `${url}${url.includes('?') ? '&' : '?'}max_msec=${EXAMPLE_TEASER_MS}`;
}

/** The example URLs carry no token, so asking again gives the same one. */
export async function renewLessonVideoUrl(
  courseId: string,
  lessonId: string,
): Promise<string | null> {
  return quiet(await lessonVideoUrl(courseId, lessonId));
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

/**
 * Every account opens but one with `mockAuth.takenEmail` or
 * `mockAuth.takenUsername`, which another member already has.
 */
export async function signUp(
  email: string,
  username: string,
  _password: string,
): Promise<SignUpErrors | null> {
  await wait(600);
  if (usernameProblem(username)) return { username: 'invalido' };
  const found: SignUpErrors = {};
  if (email === data.mockAuth.takenEmail) found.email = 'em-uso';
  if (username === data.mockAuth.takenUsername) found.username = 'em-uso';
  return Object.keys(found).length > 0 ? found : null;
}

/** Nothing to end: the example data needs no session. */
export async function signOut() {
  return respond(null, { revalidate: '' });
}

/**
 * No Google here: the sign-in comes straight back, as a new account would,
 * so the demo walks on to making a username.
 */
export async function startGoogleSignIn(): Promise<string> {
  return '/entrar-com-google/retorno?code=exemplo';
}

export async function finishGoogleSignIn(code: string | null): Promise<GoogleSignIn> {
  return code ? 'nome-de-usuario' : 'recusado';
}

/** Every valid name is free but `mockAuth.takenUsername`. */
export async function usernameAvailable(username: string): Promise<boolean> {
  await wait(300);
  return !usernameProblem(username) && username !== data.mockAuth.takenUsername;
}

export async function createUsername(username: string): Promise<UsernameResult> {
  await wait(600);
  if (usernameProblem(username)) return 'invalido';
  return username === data.mockAuth.takenUsername ? 'em-uso' : 'feito';
}

/** Swaps the Creator's notices (and how many are unread); no argument restores the seed. */
export function seedNotices(next: Notice[] = data.notices, unread = 2) {
  notices = clone(next);
  unreadNotices = unread;
  revalidate('notices');
  revalidate('unread-notices');
}

export async function readNotices(): Promise<Notice[]> {
  return clone(notices);
}

export async function unreadNoticeCount(): Promise<number> {
  return unreadNotices;
}

export async function markNoticesRead() {
  unreadNotices = 0;
  revalidate('unread-notices');
  return respond(null, { revalidate: 'unread-notices' });
}

/** No socket here: the notices are what was loaded. */
export async function noticesTicket(): Promise<CableTicket | null> {
  return null;
}

/** Swaps the bell's notifications; no argument restores the seed. */
export function seedNotifications(next: MemberNotification[] = data.notifications) {
  notifications = clone(next);
  revalidate('notifications');
  revalidate('unread-notifications');
}

const unseen = () => notifications.filter((item) => !item.seen).length;

export async function readNotifications(): Promise<Notifications> {
  return { items: clone(notifications), unreadCount: unseen() };
}

export async function unreadNotificationCount(): Promise<number> {
  return unseen();
}

export async function markNotificationsSeen() {
  notifications = notifications.map((item) => ({ ...item, seen: true }));
  revalidate('unread-notifications');
  return respond(null, { revalidate: 'unread-notifications' });
}

export async function readNotificationSettings(): Promise<NotificationSettings> {
  return { muted: [...muted] };
}

export async function saveNotificationSettings(next: string[]) {
  await wait(400);
  const named = new Set<string>(NOTIFICATION_GROUPS.flatMap((group) => [...group.kinds]));
  muted = next.filter((kind) => named.has(kind));
  revalidate('notification-settings');
  return respond(null, { revalidate: 'notification-settings' });
}

export async function lessonHref(_videoId: string): Promise<string | null> {
  return null;
}

/**
 * The example's price: a year at R$ 19,90 a month, the shortest term the
 * real channel sells, so no discount.
 */
const examplePriceCents = termTotalCents(
  { brl_cents_subscription_price: 1990, basis_point_discount: 1000, min_subscription_months: 12 },
  LIFETIME_MONTHS,
);

export async function readOffer(): Promise<Offer | null> {
  return {
    priceCents: examplePriceCents,
    creator: { name: platform.creator.name, bio: data.mentorBio, photoUrl: photoUrl ?? undefined },
  };
}

/** How the example Pix behaves, for a story to set (seedPix). */
export type ExamplePix = {
  /** The API makes no Pix. */
  fails?: boolean;
  /** The creator cannot be paid by Pix: their Mercado Pago account has no Pix key. */
  unavailable?: boolean;
  /** The Pix never comes: the checkout stays on "Gerando o Pix…". */
  stalls?: boolean;
  /**
   * What reading it answers. By default `pendente`; in the demo, `pago` ten
   * seconds after it was made, so a visitor sees the whole way through.
   */
  status?: PixStatus;
};

let pix: ExamplePix = {};
let pixMadeAt = 0;

/** Sets how the example Pix behaves; no argument restores the default. */
export function seedPix(next: ExamplePix = {}) {
  pix = { ...next };
}

/** How long the demo's Pix takes to be paid. */
const DEMO_PAID_AFTER_MS = 10_000;

/**
 * A Pix with a code that pays nothing: its QR code is a drawing that reads
 * as no payment.
 */
export async function startPixPayment(): Promise<PixStart> {
  if (pix.stalls) return new Promise<never>(() => {});
  await wait(800);
  if (pix.fails) return quiet(null);
  if (pix.unavailable) return quiet('indisponivel');
  pixMadeAt = Date.now();
  const hex = crypto.randomUUID().replaceAll('-', '').slice(0, 16);
  return quiet({
    code: `OR-${hex}`,
    copyPaste: `00020126-PIX-DE-EXEMPLO-SEM-COBRANCA-${hex}-5303986-5802BR-6304${hex.slice(0, 4)}`,
    qrImage: examplePixQr,
    totalCents: examplePriceCents,
  });
}

/**
 * Paid, the example Pix unlocks every locked course, as the access does.
 * Like the real one it refreshes nothing: the checkout does, as it closes.
 */
export async function readPixPayment(_code: string): Promise<PixStatus | null> {
  await wait(300);
  // Only a Pix this server made pays itself: one kept from before a restart waits.
  const demoPaid = platform.demo && pixMadeAt > 0 && Date.now() - pixMadeAt > DEMO_PAID_AFTER_MS;
  const status = pix.status ?? (demoPaid ? 'pago' : 'pendente');
  if (status === 'pago') {
    courses = courses.map((course) =>
      course.access === 'bloqueado' ? { ...course, access: 'liberado' } : course,
    );
  }
  return quiet(status);
}
