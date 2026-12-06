// What the API's CreatorChannel looks like, and what the members area reads
// from it. Pure — no I/O — like src/lib/trails.ts. Only the fields used here
// are typed; the API sends more.
import type { ApiChannelPricing } from './checkout';
import type { HubMentor } from './types';

/**
 * The channel's profile slot (`ChannelBrand`'s ProfileOrder): the newest
 * processed image, or, while the creator has none, the color and initial
 * the API suggests in its place.
 */
export type ApiProfileAsset =
  { id: string; play_url: string | null } | { color: string; initial: string };

export type ApiChannel = ApiChannelPricing & {
  id: string;
  public_name: string;
  bio: string | null;
  profile_asset: ApiProfileAsset;
  /** The brand's banner slot; null while the creator has none. */
  banner_asset: { play_url: string | null } | null;
};

/**
 * The creator's profile photo, or null when the channel has none: the
 * avatar then falls back to the initials. Each upload gets a URL of its
 * own, so a new photo is never hidden by a cached old one.
 */
export function profilePhotoUrl(channel: ApiChannel): string | null {
  return photoUrl(channel.profile_asset);
}

/** The image of a profile slot (a channel's or a member's), or null while it holds none. */
export function photoUrl(asset: ApiProfileAsset): string | null {
  return 'play_url' in asset && asset.play_url ? asset.play_url : null;
}

/** Who runs the hub, as the landing page presents them: the channel's brand. */
export function toHubMentor(channel: ApiChannel): HubMentor {
  return {
    name: channel.public_name,
    bio: channel.bio?.trim() ?? '',
    photoUrl: profilePhotoUrl(channel) ?? undefined,
  };
}

/** The channel's banner, which the landing page opens with. */
export function bannerUrl(channel: ApiChannel): string | undefined {
  return channel.banner_asset?.play_url ?? undefined;
}
