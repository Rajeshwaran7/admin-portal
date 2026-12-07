import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { APP_CONSTANTS } from '@/config/constants';
import { DataTable } from '@/shared/components/data-display/data-table';
import { PaginationControls } from '@/shared/components/data-display/pagination';
import { SearchFilterBar } from '@/shared/components/data-display/search-filter-bar';
import { Badge } from '@/shared/components/ui/badge';
import { Breadcrumbs } from '@/shared/components/ui/breadcrumb';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDialog } from '@/shared/components/ui/confirm-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { useDisclosure } from '@/shared/hooks/useDisclosure';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { usePermissions } from '@/shared/hooks/usePermissions';
import type { SortOrder } from '@/shared/types/api.types';
import { formatCurrencyCents, formatDateTime } from '@/shared/utils/format';
import { CreateProductDialog } from '../components/CreateProductDialog';
import {
  useCategoriesQuery,
  useCreateProductMutation,
  useDeleteProductMutation,
  useProductsQuery,
} from '../hooks/useProducts';
import type { ProductListParams, ProductStatus, ProductSummary } from '../types/product.types';

export function ProductsPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('products.title'));
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission('products:create');
  const canDelete = hasPermission('products:delete');

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get('page') ?? APP_CONSTANTS.DEFAULT_PAGE);
  const limit = Number(searchParams.get('limit') ?? APP_CONSTANTS.DEFAULT_PAGE_SIZE);
  const statusFilter = searchParams.get('status') ?? 'ALL';
  const sortBy = (searchParams.get('sortBy') ?? 'createdAt') as ProductListParams['sortBy'];
  const sortOrder = (searchParams.get('sortOrder') ?? 'desc') as SortOrder;

  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(searchInput, APP_CONSTANTS.DEBOUNCE_MS);
  const [virtualized, setVirtualized] = useState(false);

  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedSearch.trim()) next.set('search', debouncedSearch.trim());
        else next.delete('search');
        next.set('page', '1');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const queryParams: ProductListParams = useMemo(
    () => ({
      page,
      limit,
      search: searchParams.get('search') ?? undefined,
      status: statusFilter !== 'ALL' ? (statusFilter as ProductStatus) : undefined,
      sortBy,
      sortOrder,
    }),
    [page, limit, searchParams, statusFilter, sortBy, sortOrder],
  );

  const productsQuery = useProductsQuery(queryParams);
  const categoriesQuery = useCategoriesQuery();
  const createMutation = useCreateProductMutation();
  const deleteMutation = useDeleteProductMutation();

  const createDialog = useDisclosure();
  const [deletingProduct, setDeletingProduct] = useState<ProductSummary | null>(null);

  const columns: Array<ColumnDef<ProductSummary, unknown>> = useMemo(
    () => [
      {
        id: 'name',
        header: 'Product',
        enableSorting: true,
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.name}</p>
            <p className="font-mono text-xs text-muted-foreground">{row.original.sku}</p>
          </div>
        ),
      },
      {
        id: 'category',
        header: 'Category',
        cell: ({ row }) => <Badge variant="outline">{row.original.category.name}</Badge>,
      },
      {
        id: 'basePriceCents',
        header: 'Base Price',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="font-medium">
            {formatCurrencyCents(row.original.basePriceCents, row.original.currency)}
          </span>
        ),
      },
      {
        id: 'variants',
        header: 'Variants / Stock',
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.variantCount} SKUs ({row.original.totalStock} units)
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'ACTIVE' ? 'success' : 'secondary'}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: 'createdAt',
        header: 'Created',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) =>
          canDelete ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Delete ${row.original.name}`}
              onClick={() => setDeletingProduct(row.original)}
            >
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
            </Button>
          ) : null,
      },
    ],
    [canDelete],
  );

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[{ label: t('nav.dashboard'), href: '/' }, { label: t('products.title') }]}
        />
        <h1 className="text-2xl font-bold tracking-tight">{t('products.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('products.subtitle')}</p>
      </div>

      <SearchFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search product name or SKU..."
        filters={
          <Select
            value={statusFilter}
            onValueChange={(val) =>
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                if (val === 'ALL') next.delete('status');
                else next.set('status', val);
                next.set('page', '1');
                return next;
              })
            }
          >
            <SelectTrigger aria-label="Filter by product status" className="w-36">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="ACTIVE">ACTIVE</SelectItem>
              <SelectItem value="DRAFT">DRAFT</SelectItem>
              <SelectItem value="ARCHIVED">ARCHIVED</SelectItem>
            </SelectContent>
          </Select>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setVirtualized((v) => !v)}>
              {virtualized ? 'Standard View' : 'Virtualized View'}
            </Button>
            {canCreate ? (
              <Button size="sm" onClick={createDialog.open}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('products.createProduct')}
              </Button>
            ) : null}
          </>
        }
      />

      <DataTable
        columns={columns}
        data={productsQuery.data?.items ?? []}
        isLoading={productsQuery.isLoading}
        virtualized={virtualized}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(field, order) =>
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('sortBy', field);
            next.set('sortOrder', order);
            next.set('page', '1');
            return next;
          })
        }
      />

      <PaginationControls
        pagination={productsQuery.data?.pagination}
        onPageChange={(nextPage) =>
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('page', String(nextPage));
            return next;
          })
        }
      />

      <CreateProductDialog
        open={createDialog.isOpen}
        onOpenChange={createDialog.setIsOpen}
        categories={categoriesQuery.data ?? []}
        isSubmitting={createMutation.isPending}
        onCreate={async (payload) => {
          await createMutation.mutateAsync(payload);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        onOpenChange={(open) => {
          if (!open) setDeletingProduct(null);
        }}
        title="Delete Product"
        description={`Soft-delete ${deletingProduct?.name ?? ''}?`}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!deletingProduct) return;
          deleteMutation.mutate(deletingProduct.id, {
            onSuccess: () => setDeletingProduct(null),
          });
        }}
      />
    </div>
  );
}
