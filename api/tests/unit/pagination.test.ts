import { describe, expect, it } from 'vitest';
import {
  buildCursorPaginationMeta,
  buildOffsetPaginationMeta,
  resolveSortOrder,
} from '@/core/http/pagination';

describe('Pagination & Sorting utilities', () => {
  it('resolves allow-listed sort field and falls back to default', () => {
    const allowed = ['createdAt', 'name', 'priceCents'] as const;

    expect(resolveSortOrder('priceCents', allowed, 'createdAt', 'asc')).toEqual({
      priceCents: 'asc',
    });
    expect(resolveSortOrder('maliciousSqlColumn', allowed, 'createdAt', 'desc')).toEqual({
      createdAt: 'desc',
    });
  });

  it('builds offset pagination metadata accurately', () => {
    expect(buildOffsetPaginationMeta(1, 20, 45)).toEqual({
      mode: 'offset',
      page: 1,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
    });

    expect(buildOffsetPaginationMeta(3, 20, 45)).toEqual({
      mode: 'offset',
      page: 3,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: false,
    });
  });

  it('builds cursor pagination metadata and trims lookahead item', () => {
    const rows = [{ id: '1' }, { id: '2' }, { id: '3' }];
    const result = buildCursorPaginationMeta(rows, 2);

    expect(result.trimmedItems).toEqual([{ id: '1' }, { id: '2' }]);
    expect(result.meta).toEqual({
      mode: 'cursor',
      limit: 2,
      hasNextPage: true,
      nextCursor: '2',
    });
  });
});
