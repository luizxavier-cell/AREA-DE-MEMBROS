// Camada de dados da área de membros — o único módulo que as páginas usam
// para ler e gravar dados.
//
// Cursos (as trilhas do CreatorChannel), aulas (os vídeos de cada trilha), o
// progresso, a foto de perfil do criador, o cadastro, o login (e-mail e senha,
// ou Google pelas rotas em src/routes/entrar-com-google), o nome de usuário, os avisos
// do criador e as notificações vêm do backend por um BFF: cada função abaixo marcada
// 'use server' roda no servidor deste app (src/server/backend.ts), que chama
// a API como o domain user logado. O navegador nunca fala com a API.
// O resto ainda lê src/lib/mock-data.ts e vive em memória.
//
// As leituras passam por query() do router: cache por chave, deduplicação
// entre preload e render, e revalidação após mutações.
import { query, revalidate } from '@solidjs/router';

import * as backend from '../server/backend';
import * as data from './mock-data';
import type { CableTicket } from './cable';
import type { Course, Hub, Member, Notice, NotificationSettings, Notifications } from './types';

let member = data.member;

/** Plain copies, so callers can never mutate the source of truth. */
const clone = <T>(value: T): T => structuredClone(value);

export const getMember = query(async (): Promise<Member> => clone(member), 'member');

export const getCourses = query(async (): Promise<Course[]> => {
  'use server';
  return backend.listCourses();
}, 'courses');

export const getCourse = query(async (id: string): Promise<Course | null> => {
  'use server';
  return backend.findCourse(id);
}, 'course');

export const getProgress = query(async () => {
  'use server';
  return backend.readProgress();
}, 'progress');

/**
 * The lesson's playable URL (HLS), signed by the API for a few hours, so it
 * is read when the lesson opens rather than with the course. Null when the
 * member has no access to it.
 */
export const getLessonVideoUrl = query(
  async (courseId: string, lessonId: string): Promise<string | null> => {
    'use server';
    return backend.lessonVideoUrl(courseId, lessonId);
  },
  'lesson-video-url',
);

/**
 * The creator's profile photo: the CreatorChannel's own, so one the creator
 * changes there shows here too. Null when the channel has none.
 */
export const getCreatorPhoto = query(async (): Promise<string | null> => {
  'use server';
  return backend.creatorPhotoUrl();
}, 'creator-photo');

/**
 * What the landing page shows of the CreatorChannel: who runs the hub
 * (name, bio, photo), the banner and the courses. Public: read without a
 * member. Follows the channel like the photo above.
 */
export const getHub = query(async (): Promise<Hub> => {
  'use server';
  return backend.readHub();
}, 'hub');

export const getNextLive = query(async () => clone(data.nextLive), 'next-live');

export const getFaqs = query(async () => clone(data.faqs), 'faqs');

/**
 * The Creator's notices to the member, newest first (the API's direct
 * messages, the Creator's side only: the member does not answer here).
 */
export const getNotices = query(async (): Promise<Notice[]> => {
  'use server';
  return backend.readNotices();
}, 'notices');

/** How many notices the member has not opened, for the Avisos link. */
export const getUnreadNotices = query(async (): Promise<number> => {
  'use server';
  return backend.unreadNoticeCount();
}, 'unread-notices');

/** The member opened the notices. */
export async function markNoticesRead() {
  'use server';
  // The answer carries which queries to read again.
  return backend.markNoticesRead();
}

/**
 * A one-connection ticket for the API's socket, so the Avisos page hears a
 * notice the moment it is sent (src/lib/live-notices.ts). Null when there is
 * no live feed (an unverified e-mail; the demo).
 */
export async function getNoticesTicket(): Promise<CableTicket | null> {
  'use server';
  return backend.noticesTicket();
}

/** The bell: the member's notifications, newest first, and the unseen count. */
export const getNotifications = query(async (): Promise<Notifications> => {
  'use server';
  return backend.readNotifications();
}, 'notifications');

/** The bell's count alone: cheap, so the page asks for it again now and then. */
export const getUnreadNotifications = query(async (): Promise<number> => {
  'use server';
  return backend.unreadNotificationCount();
}, 'unread-notifications');

/** The member opened the bell: everything up to now is seen. */
export async function markNotificationsSeen() {
  'use server';
  // The answer carries which queries to read again.
  return backend.markNotificationsSeen();
}

/** Which kinds of notification the member turned off. */
export const getNotificationSettings = query(async (): Promise<NotificationSettings> => {
  'use server';
  return backend.readNotificationSettings();
}, 'notification-settings');

export async function saveNotificationSettings(muted: string[]) {
  'use server';
  // The answer carries which queries to read again.
  return backend.saveNotificationSettings(muted);
}

/** Marks a lesson as done (or not done) and refreshes what depends on it. */
export async function setLessonCompleted(courseId: string, lessonId: string, completed: boolean) {
  'use server';
  await backend.saveLessonCompleted(courseId, lessonId, completed);
}

/**
 * Remembers the lesson the member opened, for "Continuar de onde parou".
 * Quiet on purpose: nothing on the lesson page depends on it, and the next
 * navigation to another page reads it fresh.
 */
export async function recordLessonVisit(courseId: string, lessonId: string) {
  'use server';
  return backend.recordVisit(courseId, lessonId);
}

export async function updateProfile(changes: Pick<Member, 'name' | 'email'>) {
  member = { ...member, ...changes };
  revalidate(getMember.key);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** E-mail and password sign-in, with no e-mail confirmation. False when they don't match. */
export async function signIn(email: string, password: string): Promise<boolean> {
  'use server';
  return backend.signIn(email, password);
}

/**
 * Opens an account on the channel and signs the new member in. Null when it
 * opened; otherwise what kept it from opening, by field (see SignUpErrors in
 * src/server/backend.ts).
 */
export async function signUp(email: string, username: string, password: string) {
  'use server';
  return backend.signUp(email, username, password);
}

/** Whether a username is free on the channel. False for one the rules refuse. */
export async function checkUsername(username: string): Promise<boolean> {
  'use server';
  return backend.usernameAvailable(username);
}

/**
 * Makes the member's username, in place of the placeholder a Google sign-up
 * gets: `feito`, `em-uso` (another member has it) or `invalido`.
 */
export async function createUsername(username: string) {
  'use server';
  return backend.createUsername(username);
}

/**
 * Ends the session: revokes the member's tokens at the API and drops the
 * cookie. The sign-in page runs it, since "Sair" links there.
 */
export async function signOut(): Promise<void> {
  'use server';
  await backend.signOut();
}

/**
 * E-mails a one-time code to reset the password. Resolves the same whether
 * or not the account exists, so the form can't be used to discover accounts.
 */
export async function requestPasswordReset(_email: string): Promise<void> {
  await wait(400);
}

/** Checks the code without using it up. False when wrong or expired. */
export async function verifyResetCode(_email: string, code: string): Promise<boolean> {
  await wait(400);
  return code === data.mockAuth.resetCode;
}

/** Sets the new password. The backend must validate the code again here. */
export async function resetPassword(
  _email: string,
  _code: string,
  _password: string,
): Promise<void> {
  await wait(400);
}
