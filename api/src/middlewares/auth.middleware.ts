import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { requestContext } from '@/core/context/request-context';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { ISessionRevocationService } from '@/core/security/session-revocation.service';
import type { ITokenService } from '@/core/security/token-service';

export function createAuthMiddleware(
  tokenService: ITokenService,
  sessionRevocationService?: ISessionRevocationService,
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or malformed Authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Missing bearer token'));
      return;
    }

    void (async () => {
      const payload = tokenService.verifyAccessToken(token);
      if (sessionRevocationService) {
        const authorized = await sessionRevocationService.isTokenAuthorized(
          payload.sub,
          payload.tv ?? 1,
        );
        if (!authorized) {
          throw new UnauthorizedError('Your session or account access has been revoked', {
            reason: 'SESSION_REVOKED',
          });
        }
      }

      req.user = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles,
        permissions: payload.permissions,
      };
      requestContext.setUserId(payload.sub);
      next();
    })().catch((error: unknown) => {
      next(error);
    });
  };
}
