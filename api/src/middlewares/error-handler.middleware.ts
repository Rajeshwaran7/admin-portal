import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import { AppError, ErrorCode } from '@/core/errors/app-error';
import { NotFoundError } from '@/core/errors/http-errors';
import { ApiResponse } from '@/core/http/api-response';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error({ err, path: req.originalUrl }, 'Non-operational AppError');
    } else {
      logger.warn(
        { code: err.code, statusCode: err.statusCode, path: req.originalUrl, message: err.message },
        'Operational AppError',
      );
    }

    res.status(err.statusCode).json(ApiResponse.error(err.code, err.message, err.details));
    return;
  }

  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    res
      .status(422)
      .json(ApiResponse.error(ErrorCode.VALIDATION_ERROR, 'Validation failed', { issues }));
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json(
        ApiResponse.error(ErrorCode.CONFLICT, 'Unique constraint violation', {
          target: err.meta?.target,
        }),
      );
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json(ApiResponse.error(ErrorCode.NOT_FOUND, 'Record not found'));
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json(ApiResponse.error(ErrorCode.BAD_REQUEST, 'Invalid reference relation'));
      return;
    }
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json(ApiResponse.error(ErrorCode.BAD_REQUEST, 'Malformed JSON payload'));
    return;
  }

  logger.error({ err, path: req.originalUrl }, 'Unhandled internal error');

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred'
      : err instanceof Error
        ? err.message
        : 'Unknown error';

  res.status(500).json(ApiResponse.error(ErrorCode.INTERNAL_SERVER_ERROR, message));
}
