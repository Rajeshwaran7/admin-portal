export interface PaginationMeta {
  mode: 'offset' | 'cursor';
  limit: number;
  total?: number;
  page?: number;
  totalPages?: number;
  hasNextPage: boolean;
  nextCursor?: number | null;
}

export interface ResponseMeta {
  requestId?: string;
  timestamp: string;
  pagination?: PaginationMeta;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
  meta: ResponseMeta;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
  meta?: ResponseMeta;
}

export interface PaginatedList<T> {
  items: T[];
  pagination: PaginationMeta;
}

export type SortOrder = 'asc' | 'desc';

export interface BaseListParams {
  page?: number;
  limit?: number;
  cursor?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
}
