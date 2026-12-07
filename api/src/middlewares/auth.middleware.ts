import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { requestContext } from '@/core/context/request-context';
import { UnauthorizedError } from '@/core/errors/http-errors';
import type { ITokenService } from '@/core/security/token-service';

export function createAuthMiddleware(tokenService: ITokenService): RequestHandler {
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

    try {
      const payload = tokenService.verifyAccessToken(token);
      req.user = {
        id: payload.sub,
        email: payload.email,
        roles: payload.roles,
        permissions: payload.permissions,
      };
      requestContext.setUserId(payload.sub);
      next();
    } catch (error) {
      next(error);
    }
  };
}
