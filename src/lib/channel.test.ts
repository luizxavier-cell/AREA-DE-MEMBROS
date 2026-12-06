import { describe, expect, it } from 'vitest';

import { bannerUrl, profilePhotoUrl, toHubMentor, type ApiChannel } from './channel';

const channel = (profile_asset: ApiChannel['profile_asset']): ApiChannel => ({
  id: 'c1',
  public_name: 'Luiz Xavier',
  bio: '  Gestor de tráfego.  ',
  profile_asset,
  banner_asset: null,
  brl_cents_subscription_price: 1990,
  basis_point_discount: 1000,
  min_subscription_months: 12,
});

describe('profilePhotoUrl', () => {
  it("is the processed image of the channel's profile slot", () => {
    const url = 'https://cdn.test/public/creators/0199/s_profile.jpg';
    expect(profilePhotoUrl(channel({ id: 'a1', play_url: url }))).toBe(url);
  });

  it('is null while the channel has no photo (the API sends a color and an initial)', () => {
    expect(profilePhotoUrl(channel({ color: '#F44336', initial: 'M' }))).toBeNull();
  });

  it('is null for an image with no URL', () => {
    expect(profilePhotoUrl(channel({ id: 'a1', play_url: null }))).toBeNull();
  });
});

describe('toHubMentor', () => {
  it("is the channel's public name, bio and photo", () => {
    const url = 'https://cdn.test/public/creators/0199/s_profile.jpg';
    expect(toHubMentor(channel({ id: 'a1', play_url: url }))).toEqual({
      name: 'Luiz Xavier',
      bio: 'Gestor de tráfego.',
      photoUrl: url,
    });
  });

  it('has no photo and an empty bio when the channel has neither', () => {
    const mentor = toHubMentor({ ...channel({ color: '#F44336', initial: 'M' }), bio: null });
    expect(mentor).toEqual({ name: 'Luiz Xavier', bio: '', photoUrl: undefined });
  });
});

describe('bannerUrl', () => {
  it("is the processed image of the channel's banner slot, when there is one", () => {
    const base = channel({ color: '#F44336', initial: 'M' });
    expect(bannerUrl(base)).toBeUndefined();
    expect(bannerUrl({ ...base, banner_asset: { play_url: 'https://cdn.test/b.jpg' } })).toBe(
      'https://cdn.test/b.jpg',
    );
  });
});
