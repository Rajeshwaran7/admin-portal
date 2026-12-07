import { describe, expect, it } from 'vitest';
import { evaluateAccess, hasAllPermissions, hasAnyRole, hasRole } from '@/core/auth/rbac';
import { sanitizePlainText, toSafeHref } from '@/shared/utils/sanitize';

describe('RBAC evaluator & XSS sanitization', () => {
  const manager = {
    roles: ['MANAGER'],
    permissions: ['users:read', 'products:read', 'products:create'],
  };

  it('evaluates role and permission policies accurately', () => {
    expect(hasRole(manager, 'MANAGER')).toBe(true);
    expect(hasAnyRole(manager, ['ADMIN', 'MANAGER'])).toBe(true);
    expect(hasAllPermissions(manager, ['users:read', 'products:create'])).toBe(true);
    expect(hasAllPermissions(manager, ['users:read', 'users:manage'])).toBe(false);

    expect(evaluateAccess(manager, { permissions: ['users:manage'] })).toBe(false);
    expect(
      evaluateAccess(manager, {
        permissions: ['users:manage', 'users:read'],
        requireAllPermissions: false,
      }),
    ).toBe(true);
  });

  it('sanitizes unsafe HTML and blocks javascript: URLs', () => {
    expect(sanitizePlainText('<script>alert(1)</script>Hello')).toBe('scriptalert(1)/scriptHello');
    expect(toSafeHref('javascript:alert(1)')).toBeNull();
    expect(toSafeHref('https://example.com/docs')).toBe('https://example.com/docs');
  });
});
