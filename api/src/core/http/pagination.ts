import { z } from 'zod';
import type { PaginationMeta } from './api-response';

export const SortOrder = {
  ASC: 'asc',
  DESC: 'desc',
} as const;

export type SortOrderType = (typeof SortOrder)[keyof typeof SortOrder];

export const basePaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

/**
 * Safely maps a requested sort field against an allow-list of database columns
 * to prevent arbitrary column injection or unindexed sort DOS attacks.
 */
export function resolveSortOrder<TField extends string>(
  requestedField: string | undefined,
  allowedFields: readonly TField[],
  defaultField: TField,
  sortOrder: SortOrderType = 'desc',
): Record<string, SortOrderType> {
  const field =
    requestedField && (allowedFields as readonly string[]).includes(requestedField)
      ? requestedField
      : defaultField;
  return { [field]: sortOrder };
}

export function buildOffsetPaginationMeta(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    mode: 'offset',
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
  };
}

export function buildCursorPaginationMeta<T extends { id: number }>(
  items: T[],
  limit: number,
): { trimmedItems: T[]; meta: PaginationMeta } {
  const hasNextPage = items.length > limit;
  const trimmedItems = hasNextPage ? items.slice(0, limit) : items;
  const lastItem = trimmedItems[trimmedItems.length - 1];
  return {
    trimmedItems,
    meta: {
      mode: 'cursor',
      limit,
      hasNextPage,
      nextCursor: hasNextPage && lastItem ? lastItem.id : null,
    },
  };
}
