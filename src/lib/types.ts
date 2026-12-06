// The platform's data model. Everything here is plain JSON: query results
// are serialized from the server render into the page for hydration, so no
// functions, classes or Dates — dates travel as ISO strings.

export type LessonKind = 'video' | 'texto' | 'ao-vivo';

export type Material = {
  name: string;
  format: 'PDF' | 'XLSX' | 'ZIP' | 'Link';
  size?: string;
  href: string;
};

export type Lesson = {
  /** Unique within its course; used in the URL. */
  id: string;
  title: string;
  kind: LessonKind;
  durationSec: number;
  summary: string;
  /** HLS manifest (`.m3u8`) URL sent by the API. */
  videoUrl?: string;
  materials?: Material[];
};

export type CourseModule = {
  id: string;
  title: string;
  /** Drip content: the module unlocks at this instant (ISO). */
  releaseAt?: string;
  lessons: Lesson[];
};

/**
 * `liberado`: part of the member's plan. `bloqueado`: shown in the
 * storefront section with an offer link. `em-breve`: announced, not out yet.
 */
export type CourseAccess = 'liberado' | 'bloqueado' | 'em-breve';

export type CourseIcon =
  | 'sparkles'
  | 'rocket'
  | 'clapperboard'
  | 'fingerprint'
  | 'radio'
  | 'gift'
  | 'badge-check'
  | 'briefcase'
  | 'camera';

export type Course = {
  /** Slug, used in the URL. */
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  level: 'Iniciante' | 'Intermediário' | 'Avançado' | 'Todos os níveis';
  instructor: string;
  /** Hue (0–360) of the generated cover gradient. */
  hue: number;
  icon: CourseIcon;
  /** Optional cover image; replaces the generated cover when set. */
  coverUrl?: string;
  access: CourseAccess;
  /** For `bloqueado`: where the member buys access. */
  offerUrl?: string;
  /** For `em-breve`: launch date (ISO). */
  launchAt?: string;
  outcomes: string[];
  updatedAt: string;
  modules: CourseModule[];
};

/** The signed-in member's own account (src/lib/account.ts reads it from the API). */
export type Member = {
  username: string;
  email: string;
  /** Unconfirmed, the account is deleted a month after it opened (see `deletionDate`). */
  emailVerified: boolean;
  /** When the account opened (ISO). */
  memberSince: string;
  avatarUrl?: string;
};

/** Who runs the hub, on the landing page: the CreatorChannel's brand. */
export type HubMentor = { name: string; bio: string; photoUrl?: string };

/** A course on the landing page: read without a member, so with no lessons. */
export type HubCourse = { course: Course; lessonCount: number; durationSec: number };

/**
 * What the landing page shows of the channel. `mentor` is null (and
 * `courses` empty) when the API could not be read: the page still sells.
 */
export type Hub = {
  mentor: HubMentor | null;
  /** The channel's banner: the picture the page opens with. */
  bannerUrl?: string;
  courses: HubCourse[];
};

export type Progress = {
  /** Completed lessons as "courseId/lessonId". */
  completed: string[];
  /** Last lesson opened per course. */
  lastLesson: Record<string, string>;
  /** Course the member studied most recently. */
  lastCourseId?: string;
};

export type Faq = { question: string; answer: string };

/** A picture, audio or video sent with a notice; `url` is signed for a few hours. */
export type NoticeAttachment = { type: 'image' | 'audio' | 'video'; url: string };

/**
 * A notice from the Creator: a message they sent the member (the API's
 * direct messages, of which the member only reads the Creator's side).
 */
export type Notice = {
  id: string;
  text: string;
  sentAt: string;
  attachment?: NoticeAttachment;
  /** A GIF that is the whole notice. */
  gifUrl?: string;
};

/** A notification the API has for the member, as the bell lists it. */
export type MemberNotification = {
  id: string;
  /** What happened, as one sentence: "Luiz Xavier publicou uma nova aula". */
  text: string;
  /** What it is about: the lesson's title, the comment. */
  detail?: string;
  /** Where it leads; none for what the members area has no page for. */
  href?: string;
  createdAt: string;
  seen: boolean;
  actor: { name: string; photoUrl?: string };
};

export type Notifications = { items: MemberNotification[]; unreadCount: number };

/** Which kinds of notification the member turned off (the API's `muted_kinds`). */
export type NotificationSettings = { muted: string[] };
