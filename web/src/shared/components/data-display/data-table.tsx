import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import type { SortOrder } from '@/shared/types/api.types';
import { cn } from '@/shared/utils/cn';
import { EmptyState } from '../ui/empty-state';
import { Skeleton } from '../ui/skeleton';

export interface DataTableProps<TData> {
  columns: Array<ColumnDef<TData, unknown>>;
  data: TData[];
  isLoading?: boolean;
  sortBy?: string;
  sortOrder?: SortOrder;
  onSortChange?: (field: string, order: SortOrder) => void;
  virtualized?: boolean;
  virtualContainerHeightPx?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  sortBy,
  sortOrder = 'desc',
  onSortChange,
  virtualized = false,
  virtualContainerHeightPx = 480,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyAction,
}: DataTableProps<TData>) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: sortOrder === 'desc' }] : [];

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    manualSorting: true,
    manualPagination: true,
    getCoreRowModel: getCoreRowModel(),
  });

  const rows = table.getRowModel().rows;

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 52,
    overscan: 8,
    enabled: virtualized,
  });

  if (isLoading) {
    return (
      <div className="space-y-2 rounded-lg border p-4" aria-busy="true" aria-label="Loading table">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  const handleHeaderSort = (columnId: string, canSort: boolean) => {
    if (!canSort || !onSortChange) return;
    const nextOrder: SortOrder = sortBy === columnId && sortOrder === 'asc' ? 'desc' : 'asc';
    onSortChange(columnId, nextOrder);
  };

  return (
    <div
      ref={scrollContainerRef}
      style={virtualized ? { maxHeight: `${virtualContainerHeightPx}px` } : undefined}
      className={cn('w-full overflow-auto rounded-lg border bg-card', virtualized && 'relative')}
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 border-b bg-muted/80 backdrop-blur-sm">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort = Boolean(onSortChange && header.column.columnDef.enableSorting);
                const isSorted = sortBy === header.column.id;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 font-medium text-muted-foreground"
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={() => handleHeaderSort(header.column.id, canSort)}
                        className="inline-flex items-center gap-1.5 hover:text-foreground"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {isSorted ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>

        <tbody className="divide-y">
          {virtualized ? (
            <>
              {rowVirtualizer.getVirtualItems().length > 0 &&
              (rowVirtualizer.getVirtualItems()[0]?.start ?? 0) > 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    style={{ height: `${rowVirtualizer.getVirtualItems()[0]?.start ?? 0}px` }}
                  />
                </tr>
              ) : null}

              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) return null;
                return (
                  <tr key={row.id} className="transition-colors hover:bg-muted/40">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 align-middle">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}

              {(() => {
                const vItems = rowVirtualizer.getVirtualItems();
                const last = vItems[vItems.length - 1];
                const paddingBottom = last ? rowVirtualizer.getTotalSize() - last.end : 0;
                return paddingBottom > 0 ? (
                  <tr>
                    <td colSpan={columns.length} style={{ height: `${paddingBottom}px` }} />
                  </tr>
                ) : null;
              })()}
            </>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="transition-colors hover:bg-muted/40">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3 align-middle">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
