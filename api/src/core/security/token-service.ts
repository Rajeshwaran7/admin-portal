import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '@/config/env';
import { UnauthorizedError } from '@/core/errors/http-errors';
import { parseDurationToMs } from '@/utils/date.util';

export interface AccessTokenPayload {
  sub: number;
  email: string;
  roles: string[];
  permissions: string[];
  tv?: number;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: number;
  jti: string;
  familyId: string;
  tv?: number;
  type: 'refresh';
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresIn: string;
  refreshTokenExpiresAt: Date;
  refreshTokenId: string;
}

export interface ITokenService {
  issueTokenPair(params: {
    userId: number;
    email: string;
    roles: string[];
    permissions: string[];
    tokenVersion?: number;
    familyId?: string;
  }): TokenPair;
  verifyAccessToken(token: string): AccessTokenPayload;
  verifyRefreshToken(token: string): RefreshTokenPayload;
  hashToken(rawToken: string): string;
}

export class JwtTokenService implements ITokenService {
  issueTokenPair(params: {
    userId: number;
    email: string;
    roles: string[];
    permissions: string[];
    tokenVersion?: number;
    familyId?: string;
  }): TokenPair {
    const familyId = params.familyId ?? crypto.randomUUID();
    const refreshTokenId = crypto.randomUUID();
    const tokenVersion = params.tokenVersion ?? 1;

    const accessPayload: AccessTokenPayload = {
      sub: params.userId,
      email: params.email,
      roles: params.roles,
      permissions: params.permissions,
      tv: tokenVersion,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: params.userId,
      jti: refreshTokenId,
      familyId,
      tv: tokenVersion,
      type: 'refresh',
    };

    const accessToken = jwt.sign(accessPayload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });

    const refreshToken = jwt.sign(refreshPayload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });

    const refreshTokenExpiresAt = new Date(
      Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN),
    );

    return {
      accessToken,
      refreshToken,
      accessTokenExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      refreshTokenExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
      refreshTokenExpiresAt,
      refreshTokenId,
    };
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      }) as unknown as AccessTokenPayload;

      if (decoded.type !== 'access' || typeof decoded.sub !== 'number') {
        throw new UnauthorizedError('Invalid access token type');
      }

      return decoded;
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new UnauthorizedError('Invalid or expired access token', undefined, error);
    }
  }

  verifyRefreshToken(token: string): RefreshTokenPayload {
    try {
      const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      }) as unknown as RefreshTokenPayload;

      if (
        decoded.type !== 'refresh' ||
        typeof decoded.sub !== 'number' ||
        !decoded.jti ||
        !decoded.familyId
      ) {
        throw new UnauthorizedError('Invalid refresh token payload');
      }

      return decoded;
    } catch (error) {
      if (error instanceof UnauthorizedError) throw error;
      throw new UnauthorizedError('Invalid or expired refresh token', undefined, error);
    }
  }

  hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }
}
