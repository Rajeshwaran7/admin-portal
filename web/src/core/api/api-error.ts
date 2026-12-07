import axios from 'axios';
import type { ApiErrorResponse } from '@/shared/types/api.types';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;
  public readonly requestId?: string;
  public readonly isCanceled: boolean;

  constructor(params: {
    message: string;
    statusCode: number;
    code: string;
    details?: Record<string, unknown>;
    requestId?: string;
    isCanceled?: boolean;
    cause?: unknown;
  }) {
    super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
    this.name = 'ApiClientError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
    this.isCanceled = params.isCanceled ?? false;
  }
}

export function parseApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isCancel(error)) {
    return new ApiClientError({
      message: 'Request was canceled',
      statusCode: 0,
      code: 'REQUEST_CANCELED',
      isCanceled: true,
      cause: error,
    });
  }

  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const statusCode = error.response?.status ?? 0;
    const payload = error.response?.data;

    if (payload && payload.success === false && payload.error) {
      return new ApiClientError({
        message: payload.error.message,
        statusCode,
        code: payload.error.code,
        details: payload.error.details,
        requestId: payload.meta?.requestId,
        cause: error,
      });
    }

    if (error.code === 'ECONNABORTED') {
      return new ApiClientError({
        message: 'Request timed out. Please try again.',
        statusCode: 408,
        code: 'REQUEST_TIMEOUT',
        cause: error,
      });
    }

    return new ApiClientError({
      message: error.message || 'Network request failed',
      statusCode,
      code: statusCode >= 500 ? 'SERVER_ERROR' : 'NETWORK_ERROR',
      cause: error,
    });
  }

  if (error instanceof Error) {
    return new ApiClientError({
      message: error.message,
      statusCode: 500,
      code: 'UNKNOWN_ERROR',
      cause: error,
    });
  }

  return new ApiClientError({
    message: 'An unexpected error occurred',
    statusCode: 500,
    code: 'UNKNOWN_ERROR',
    cause: error,
  });
}
