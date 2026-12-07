import { describe, expect, it } from 'vitest';
import { UnauthorizedError } from '@/core/errors/http-errors';
import { JwtTokenService } from '@/core/security/token-service';

describe('JwtTokenService', () => {
  const tokenService = new JwtTokenService();

  it('issues and verifies access and refresh token pairs', () => {
    const pair = tokenService.issueTokenPair({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'alice@enterprise.local',
      roles: ['ADMIN'],
      permissions: ['products:read', 'products:create'],
    });

    const access = tokenService.verifyAccessToken(pair.accessToken);
    expect(access.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(access.roles).toEqual(['ADMIN']);
    expect(access.permissions).toContain('products:create');

    const refresh = tokenService.verifyRefreshToken(pair.refreshToken);
    expect(refresh.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(refresh.familyId).toBeTruthy();
  });

  it('rejects refresh token passed as access token', () => {
    const pair = tokenService.issueTokenPair({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'alice@enterprise.local',
      roles: ['USER'],
      permissions: ['products:read'],
    });

    expect(() => tokenService.verifyAccessToken(pair.refreshToken)).toThrow(UnauthorizedError);
  });

  it('hashes tokens deterministically with SHA-256', () => {
    const h1 = tokenService.hashToken('sample-token');
    const h2 = tokenService.hashToken('sample-token');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
