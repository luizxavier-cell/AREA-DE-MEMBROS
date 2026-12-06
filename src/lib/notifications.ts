// The API's notifications (`GET /notifications`) as the bell lists them, and
// the kinds a member can turn off. Pure, so the server, the pages and the
// unit tests share it.
//
// A member is told about what their channel publishes (`video_published`,
// `bud_published`, `post_published`, `drop_published`, `live_started`) and
// about themselves (`comment_replied`, `comment_liked`,
// `subscription_expiring`, `raffle_won`). The other kinds are a creator's.
import { platform } from './config';
import type { MemberNotification } from './types';

export type ApiNotification = {
  id: string;
  kind: string;
  /** Unix seconds. */
  created_at: number;
  seen: boolean;
  actor: {
    id: string;
    username: string;
    type: 'creator_channel' | 'domain_user';
    profile_asset?: { play_url?: string | null } | null;
  };
  target: {
    id: string;
    type: 'video' | 'post' | 'drop' | 'live_stream' | 'trail' | 'raffle';
    title: string | null;
  } | null;
  comment: { id: string; content: string | null } | null;
};

/**
 * Where a video leads: a server route that finds the trail it is a lesson
 * of and opens it there (src/routes/abrir/video/[id].ts). The notification
 * itself does not name the trail.
 */
export const videoHref = (videoId: string) => `/abrir/video/${encodeURIComponent(videoId)}`;

function actorOf(notification: ApiNotification) {
  const { actor } = notification;
  return {
    name: actor.type === 'creator_channel' ? platform.creator.name : `@${actor.username}`,
    photoUrl: actor.profile_asset?.play_url ?? undefined,
  };
}

/** The sentence a kind makes, with who did it; null for a kind that is not a member's. */
function sentence(kind: string, actor: string): string | null {
  switch (kind) {
    case 'video_published':
      return `${actor} publicou uma nova aula`;
    case 'bud_published':
      return `${actor} publicou um vídeo curto`;
    case 'post_published':
      return `${actor} fez uma nova publicação`;
    case 'drop_published':
      return `${actor} publicou um drop`;
    case 'live_started':
      return `${actor} está ao vivo agora`;
    case 'comment_replied':
      return `${actor} respondeu ao seu comentário`;
    case 'comment_liked':
      return `${actor} curtiu seu comentário`;
    // The access is sold as lifetime: the API's notice that it is about to
    // end is no member's to read here.
    case 'subscription_expiring':
      return null;
    case 'raffle_won':
      return 'Você ganhou um sorteio!';
    default:
      return null;
  }
}

export function toMemberNotification(notification: ApiNotification): MemberNotification | null {
  const actor = actorOf(notification);
  const text = sentence(notification.kind, actor.name);
  if (!text) return null;

  const { target, comment } = notification;
  const detail = comment?.content?.trim() || target?.title?.trim() || undefined;
  return {
    id: notification.id,
    text,
    detail,
    // Only a video has a page here: its lesson.
    href: target?.type === 'video' ? videoHref(target.id) : undefined,
    createdAt: new Date(notification.created_at * 1000).toISOString(),
    seen: notification.seen,
    actor,
  };
}

/** "99+" past 99: the API stops counting at 100. */
export const unreadLabel = (count: number) => (count > 99 ? '99+' : String(count));

/** The switches on the account page, each turning off the kinds it names. */
export const NOTIFICATION_GROUPS = [
  {
    id: 'aulas',
    label: 'Novas aulas e vídeos',
    description: `Quando ${platform.creator.name} publicar uma aula ou um vídeo.`,
    kinds: ['video_published', 'bud_published'],
  },
  {
    id: 'publicacoes',
    label: 'Publicações',
    description: 'Novas publicações e drops.',
    kinds: ['post_published', 'drop_published'],
  },
  {
    id: 'ao-vivo',
    label: 'Ao vivo',
    description: `Quando ${platform.creator.name} entrar ao vivo.`,
    kinds: ['live_started'],
  },
  {
    id: 'comentarios',
    label: 'Seus comentários',
    description: 'Respostas e curtidas nos seus comentários.',
    kinds: ['comment_replied', 'comment_liked'],
  },
  {
    id: 'conta',
    label: 'Sua conta',
    description: 'Sorteios que você ganhar.',
    kinds: ['subscription_expiring', 'raffle_won'],
  },
] as const;

/** The kinds muted once the given groups are off. */
export function mutedKinds(offGroups: readonly string[]): string[] {
  return NOTIFICATION_GROUPS.filter((group) => offGroups.includes(group.id)).flatMap((group) => [
    ...group.kinds,
  ]);
}

/** Whether a group is on: none of its kinds is muted. */
export const groupOn = (groupId: string, muted: readonly string[]) =>
  NOTIFICATION_GROUPS.find((group) => group.id === groupId)?.kinds.every(
    (kind) => !muted.includes(kind),
  ) ?? true;
