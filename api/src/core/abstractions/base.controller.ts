import type { Response } from 'express';
import { ApiResponse, type PaginationMeta } from '@/core/http/api-response';

/**
 * Abstract base controller enforcing standardized HTTP response envelopes
 * across all feature controllers.
 */
export abstract class BaseController {
  protected ok<T>(res: Response, data: T, message?: string, pagination?: PaginationMeta): void {
    res.status(200).json(ApiResponse.success(data, message, pagination));
  }

  protected created<T>(res: Response, data: T, message = 'Created successfully'): void {
    res.status(201).json(ApiResponse.success(data, message));
  }

  protected noContent(res: Response): void {
    res.status(204).send();
  }
}
