import type { NextFunction, Request, Response } from 'express';
import { EntityNotFoundError, OptimisticLockVersionMismatchError, QueryFailedError } from 'typeorm';
import { ZodError } from 'zod';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import { AppError, ErrorCode } from '@/core/errors/app-error';
import { NotFoundError } from '@/core/errors/http-errors';
import { ApiResponse } from '@/core/http/api-response';

interface PgDriverError {
  code?: string;
  detail?: string;
  constraint?: string;
}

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

  if (err instanceof EntityNotFoundError) {
    res.status(404).json(ApiResponse.error(ErrorCode.NOT_FOUND, 'Record not found'));
    return;
  }

  if (err instanceof OptimisticLockVersionMismatchError) {
    res
      .status(409)
      .json(
        ApiResponse.error(
          ErrorCode.CONFLICT,
          'Resource was modified by another request. Refresh and retry.',
        ),
      );
    return;
  }

  if (err instanceof QueryFailedError) {
    const pgErr = err.driverError as PgDriverError | undefined;
    if (pgErr?.code === '23505') {
      res.status(409).json(
        ApiResponse.error(ErrorCode.CONFLICT, 'Unique constraint violation', {
          constraint: pgErr.constraint,
        }),
      );
      return;
    }
    if (pgErr?.code === '23503') {
      res.status(400).json(ApiResponse.error(ErrorCode.BAD_REQUEST, 'Invalid reference relation'));
      return;
    }
    if (pgErr?.code === '23502') {
      res.status(400).json(ApiResponse.error(ErrorCode.BAD_REQUEST, 'Missing required field'));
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
