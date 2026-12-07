import { AppError, ErrorCode, type ErrorDetails } from './app-error';

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 400, code: ErrorCode.BAD_REQUEST, details, cause });
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 422, code: ErrorCode.VALIDATION_ERROR, details, cause });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 401, code: ErrorCode.UNAUTHORIZED, details, cause });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Insufficient permissions', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 403, code: ErrorCode.FORBIDDEN, details, cause });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 404, code: ErrorCode.NOT_FOUND, details, cause });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 409, code: ErrorCode.CONFLICT, details, cause });
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests', details?: ErrorDetails, cause?: unknown) {
    super({ message, statusCode: 429, code: ErrorCode.TOO_MANY_REQUESTS, details, cause });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = 'Service temporarily unavailable',
    details?: ErrorDetails,
    cause?: unknown,
  ) {
    super({ message, statusCode: 503, code: ErrorCode.SERVICE_UNAVAILABLE, details, cause });
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'Internal server error', details?: ErrorDetails, cause?: unknown) {
    super({
      message,
      statusCode: 500,
      code: ErrorCode.INTERNAL_SERVER_ERROR,
      isOperational: false,
      details,
      cause,
    });
  }
}
