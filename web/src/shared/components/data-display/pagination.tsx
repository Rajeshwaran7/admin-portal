import { ChevronLeft, ChevronRight } from 'lucide-react';
import { APP_CONSTANTS } from '@/config/constants';
import type { PaginationMeta } from '@/shared/types/api.types';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

export interface PaginationControlsProps {
  pagination?: PaginationMeta;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (limit: number) => void;
}

export function PaginationControls({
  pagination,
  onPageChange,
  onPageSizeChange,
}: PaginationControlsProps) {
  if (!pagination) return null;

  const currentPage = pagination.page ?? 1;
  const totalPages = pagination.totalPages ?? 1;
  const total = pagination.total ?? 0;

  return (
    <div className="flex flex-col items-center justify-between gap-3 py-3 sm:flex-row">
      <div className="text-sm text-muted-foreground">
        Page <span className="font-medium text-foreground">{currentPage}</span> of{' '}
        <span className="font-medium text-foreground">{totalPages}</span>
        {typeof pagination.total === 'number' ? ` (${total} total records)` : null}
      </div>

      <div className="flex items-center gap-3">
        {onPageSizeChange ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Rows:</span>
            <Select
              value={String(pagination.limit)}
              onValueChange={(val) => onPageSizeChange(Number(val))}
            >
              <SelectTrigger aria-label="Rows per page" className="h-8 w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APP_CONSTANTS.PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next page"
            disabled={!pagination.hasNextPage}
            onClick={() => onPageChange(currentPage + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
