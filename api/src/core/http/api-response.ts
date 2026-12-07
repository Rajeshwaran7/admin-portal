import { requestContext } from '@/core/context/request-context';
import type { ErrorCode, ErrorDetails } from '@/core/errors/app-error';

export interface ResponseMeta {
  requestId?: string;
  timestamp: string;
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  mode: 'offset' | 'cursor';
  limit: number;
  total?: number;
  page?: number;
  totalPages?: number;
  hasNextPage: boolean;
  nextCursor?: number | null;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
  meta: ResponseMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode | string;
    message: string;
    details?: ErrorDetails;
  };
  meta: ResponseMeta;
}

export class ApiResponse {
  static success<T>(data: T, message?: string, pagination?: PaginationMeta): ApiSuccessResponse<T> {
    const requestId = requestContext.getRequestId();
    return {
      success: true,
      ...(message ? { message } : {}),
      data,
      meta: {
        ...(requestId ? { requestId } : {}),
        timestamp: new Date().toISOString(),
        ...(pagination ? { pagination } : {}),
      },
    };
  }

  static error(
    code: ErrorCode | string,
    message: string,
    details?: ErrorDetails,
  ): ApiErrorResponse {
    const requestId = requestContext.getRequestId();
    return {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        ...(requestId ? { requestId } : {}),
        timestamp: new Date().toISOString(),
      },
    };
  }
}
