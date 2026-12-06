import { describe, expect, it } from 'vitest';

import {
  codeRefusal,
  deletionDate,
  emailChangeRefusal,
  newPasswordProblem,
  passwordRefusal,
  toMember,
  type ApiDomainUser,
} from './account';

const user: ApiDomainUser = {
  id: '0b6f9a52-3c1d-4e8b-9f2a-7d5e4c3b2a10',
  email: 'ana@email.com',
  username: 'ana.souza',
  verified_mail: false,
  profile_asset: { color: '#7c3aed', initial: 'A' },
  created_at: '2026-11-28T13:00:00Z',
};

describe('toMember', () => {
  it("takes the account's name, e-mail, confirmation and opening date", () => {
    expect(toMember(user)).toEqual({
      username: 'ana.souza',
      email: 'ana@email.com',
      emailVerified: false,
      memberSince: '2026-11-28T13:00:00Z',
    });
  });

  it('takes the photo of the profile slot when it has one', () => {
    const photo = { id: 'a1', play_url: 'https://cdn.test/a1.jpg' };
    expect(toMember({ ...user, profile_asset: photo }).avatarUrl).toBe('https://cdn.test/a1.jpg');
    const processing = { id: 'a1', play_url: null };
    expect(toMember({ ...user, profile_asset: processing })).not.toHaveProperty('avatarUrl');
  });
});

describe('deletionDate', () => {
  const day = (iso: string) => deletionDate(iso).slice(0, 10);

  it('is a month after the account opened', () => {
    expect(day('2026-11-28T13:00:00Z')).toBe('2026-12-28');
    expect(day('2026-12-15T09:30:00Z')).toBe('2027-01-15');
  });

  it("ends on the month's last day when it has no such date", () => {
    expect(day('2027-01-31T10:00:00Z')).toBe('2027-02-28');
    expect(day('2028-01-31T10:00:00Z')).toBe('2028-02-29');
    expect(day('2026-03-31T10:00:00Z')).toBe('2026-04-30');
  });
});

describe('newPasswordProblem', () => {
  it('takes 8 to 72 characters, typed twice alike', () => {
    expect(newPasswordProblem('segredo1', 'segredo1')).toBeNull();
    expect(newPasswordProblem('x'.repeat(72), 'x'.repeat(72))).toBeNull();
  });

  it('says which field is wrong', () => {
    expect(newPasswordProblem('curta', 'curta')).toMatchObject({ field: 'password' });
    expect(newPasswordProblem('x'.repeat(73), 'x'.repeat(73))).toMatchObject({ field: 'password' });
    expect(newPasswordProblem('segredo1', 'segredo2')).toEqual({
      field: 'confirmation',
      message: 'As senhas não conferem.',
    });
  });
});

describe('refusals', () => {
  const errors = (fields: Record<string, string[]>) => ({ errors: fields });

  it('tells a code out of tries from a wrong or expired one', () => {
    expect(codeRefusal(errors({ token: ['too many attempts'] }))).toBe('tentativas');
    expect(codeRefusal(errors({ token: ['Invalid token'] }))).toBe('codigo');
    expect(codeRefusal(errors({ token: ['Expired token'] }))).toBe('codigo');
    expect(codeRefusal(null)).toBe('codigo');
  });

  it('blames the password only when the code passed', () => {
    expect(passwordRefusal(errors({ password: ['is too short'] }))).toBe('senha');
    expect(passwordRefusal(errors({ token: ['Invalid token'], password: ['x'] }))).toBe('codigo');
  });

  it("tells an e-mail another account has from one the API can't take", () => {
    expect(emailChangeRefusal(errors({ new_email: ['is already in use'] }))).toBe('em-uso');
    expect(emailChangeRefusal(errors({ new_email: ['is invalid'] }))).toBe('invalido');
  });
});
