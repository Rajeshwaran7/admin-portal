import { describe, expect, it } from 'vitest';
import { Argon2PasswordHasher } from '@/core/security/password-hasher';

describe('Argon2PasswordHasher', () => {
  const hasher = new Argon2PasswordHasher();

  it('hashes and verifies matching passwords', async () => {
    const hash = await hasher.hash('StrongPass#2026');

    expect(hash).toContain('$argon2id$');
    await expect(hasher.verify('StrongPass#2026', hash)).resolves.toBe(true);
    await expect(hasher.verify('WrongPass#2026', hash)).resolves.toBe(false);
  });

  it('returns false for malformed stored hash', async () => {
    await expect(hasher.verify('StrongPass#2026', 'not-a-valid-hash')).resolves.toBe(false);
  });
});
