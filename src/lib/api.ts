// Camada de dados da área de membros — o único módulo que as páginas usam
// para ler e gravar dados.
//
// Cursos (as trilhas do CreatorChannel), aulas (os vídeos de cada trilha), o
// progresso, o acesso vitalício que libera os cursos bloqueados e o Pix que o
// paga, a foto de perfil do criador, a conta do membro, o cadastro, o login
// (e-mail e senha, ou Google pelas rotas em src/routes/entrar-com-google), a senha,
// o e-mail, o nome de usuário, os avisos do criador e as notificações vêm do
// backend por um BFF: cada função abaixo marcada
// 'use server' roda no servidor deste app (src/server/backend.ts), que chama
// a API como o domain user logado. O navegador nunca fala com a API.
// As perguntas da Ajuda são texto fixo, em src/lib/mock-data.ts.
//
// As leituras passam por query() do router: cache por chave, deduplicação
// entre preload e render, e revalidação após mutações.
import { query } from '@solidjs/router';

import * as backend from '../server/backend';
import * as data from './mock-data';
import type { CableTicket } from './cable';
import type {
  Course,
  Hub,
  Member,
  Notice,
  NotificationSettings,
  Notifications,
  Offer,
  PixStart,
  PixStatus,
} from './types';

/** Plain copies, so callers can never mutate the source of truth. */
const clone = <T>(value: T): T => structuredClone(value);

/** The member's own account: username, e-mail and whether it is confirmed. */
export const getMember = query(async (): Promise<Member> => {
  'use server';
  return backend.readMember();
}, 'member');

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
 * What unlocks the locked courses: lifetime access to all of them, paid
 * once by Pix, at the price the API will charge. Null when the channel
 * could not be read.
 */
export const getOffer = query(async (): Promise<Offer | null> => {
  'use server';
  return backend.readOffer();
}, 'offer');

/**
 * Makes a Pix that pays the offer, in the member's name. `indisponivel`
 * while the creator cannot be paid by Pix; null when the API made none, and
 * the member can try again.
 */
export async function startPixPayment(): Promise<PixStart> {
  'use server';
  return backend.startPixPayment();
}

/**
 * Where a Pix stands, asked every few seconds while the checkout waits.
 * Null when the API could not tell. Refreshes nothing: once paid, the
 * checkout refreshes the courses as it closes.
 */
export async function readPixPayment(code: string): Promise<PixStatus | null> {
  'use server';
  return backend.readPixPayment(code);
}

/**
 * The lesson's playable URL (HLS), signed by the API for three hours, so it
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
 * The lesson's URL signed again, for the player whose token ended (the media
 * Worker then answers 410). Touches no query: the player keeps the new URL.
 */
export async function renewLessonVideoUrl(
  courseId: string,
  lessonId: string,
): Promise<string | null> {
  'use server';
  return backend.renewLessonVideoUrl(courseId, lessonId);
}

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
 * E-mails a one-time code to reset the password. Answers the same whether
 * or not the account exists, so the form can't be used to discover
 * accounts: `enviado`, or `limite` when the API holds new codes back.
 */
export async function requestPasswordReset(email: string) {
  'use server';
  return backend.requestPasswordReset(email);
}

/**
 * Sets the new password with the code `requestPasswordReset` e-mailed. The
 * API checks the code only here, and uses it up when it is right.
 */
export async function resetPassword(code: string, password: string) {
  'use server';
  return backend.resetPassword(code, password);
}

/** E-mails the signed-in member a code to change their password. */
export async function sendPasswordCode() {
  'use server';
  return backend.sendPasswordCode();
}

/** Changes the signed-in member's password with that code; they stay signed in. */
export async function changePassword(code: string, password: string) {
  'use server';
  return backend.changePassword(code, password);
}

/** E-mails the member a code to confirm their e-mail. */
export async function sendVerificationCode() {
  'use server';
  return backend.sendVerificationCode();
}

/** Confirms the member's e-mail with that code. */
export async function verifyEmail(code: string) {
  'use server';
  return backend.verifyEmail(code);
}

/** E-mails a code to a new address for the member's e-mail. */
export async function requestEmailChange(email: string) {
  'use server';
  return backend.requestEmailChange(email);
}

/**
 * Moves the member's e-mail to that address with the code sent there. Ends
 * the session: the member signs in again with the new e-mail.
 */
export async function confirmEmailChange(code: string) {
  'use server';
  return backend.confirmEmailChange(code);
}
