import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '@/core/errors/http-errors';

/**
 * RBAC middleware requiring the authenticated user to hold at least one
 * of the specified roles.
 */
export function requireRoles(...allowedRoles: string[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    const hasRole = allowedRoles.some((role) => req.user?.roles.includes(role));
    if (!hasRole) {
      next(
        new ForbiddenError('You do not have the required role to perform this action', {
          requiredRoles: allowedRoles,
        }),
      );
      return;
    }

    next();
  };
}

/**
 * Permission-based authorization middleware requiring the authenticated user
 * to possess ALL specified permission codes (e.g., 'products:create').
 */
export function requirePermissions(...requiredPermissions: string[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    const userPermissions = new Set(req.user.permissions);
    const missing = requiredPermissions.filter((perm) => !userPermissions.has(perm));

    if (missing.length > 0) {
      next(
        new ForbiddenError('Insufficient permissions to perform this action', {
          missingPermissions: missing,
        }),
      );
      return;
    }

    next();
  };
}
