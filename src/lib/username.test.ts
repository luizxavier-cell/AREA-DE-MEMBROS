import { describe, expect, it } from 'vitest';

import { isPlaceholderUsername, usernameProblem } from './username';

describe('isPlaceholderUsername', () => {
  it('is the UUID a Google sign-up gets', () => {
    expect(isPlaceholderUsername('3f2b8c1e-9d4a-4b7e-8c21-0a9e5f6d7b13')).toBe(true);
  });

  it('is not a name the member made', () => {
    expect(isPlaceholderUsername('ana.souza')).toBe(false);
    expect(isPlaceholderUsername('')).toBe(false);
    expect(isPlaceholderUsername(undefined)).toBe(false);
  });
});

describe('usernameProblem', () => {
  it('takes what the API takes', () => {
    for (const name of ['ana', 'ana.souza', 'ana_souza_2', 'a1b', 'x'.repeat(30)]) {
      expect(usernameProblem(name)).toBeNull();
    }
  });

  it('refuses what the API refuses', () => {
    expect(usernameProblem('an')).toMatch(/de 3 a 30/);
    expect(usernameProblem('x'.repeat(31))).toMatch(/de 3 a 30/);
    expect(usernameProblem('Ana')).toMatch(/minúsculas/);
    expect(usernameProblem('ana-souza')).toMatch(/minúsculas/);
    expect(usernameProblem('joão')).toMatch(/minúsculas/);
    expect(usernameProblem('.ana')).toMatch(/Comece e termine/);
    expect(usernameProblem('ana_')).toMatch(/Comece e termine/);
    expect(usernameProblem('ana._souza')).toMatch(/duas vezes/);
    expect(usernameProblem('admin')).toMatch(/reservado/);
  });

  it('refuses the placeholder itself', () => {
    expect(usernameProblem('3f2b8c1e-9d4a-4b7e-8c21-0a9e5f6d7b13')).not.toBeNull();
  });
});
