import type { ColumnDef } from '@tanstack/react-table';
import { Download, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { APP_CONSTANTS } from '@/config/constants';
import type { CsvWorkerRequest } from '@/core/workers/csv-export.worker';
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
import { useToast } from '@/shared/hooks/useToast';
import type { SortOrder } from '@/shared/types/api.types';
import { downloadBlob } from '@/shared/utils/download';
import { formatDateTime } from '@/shared/utils/format';
import { UserDetailDialog } from '../components/UserDetailDialog';
import { UserFormDialog } from '../components/UserFormDialog';
import {
  useCreateUserMutation,
  useDeleteUserMutation,
  useRolesQuery,
  useUpdateUserMutation,
  useUsersQuery,
} from '../hooks/useUsers';
import type { UserListParams, UserRecord } from '../types/user.types';

export function UsersPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('users.title'));
  const toast = useToast();
  const { hasPermission } = usePermissions();
  const canManageUsers = hasPermission('users:manage');

  const [searchParams, setSearchParams] = useSearchParams();
  const page = Number(searchParams.get('page') ?? APP_CONSTANTS.DEFAULT_PAGE);
  const limit = Number(searchParams.get('limit') ?? APP_CONSTANTS.DEFAULT_PAGE_SIZE);
  const roleFilter = searchParams.get('role') ?? 'ALL';
  const statusFilter = searchParams.get('isActive') ?? 'ALL';
  const sortBy = (searchParams.get('sortBy') ?? 'createdAt') as UserListParams['sortBy'];
  const sortOrder = (searchParams.get('sortOrder') ?? 'desc') as SortOrder;

  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(searchInput, APP_CONSTANTS.DEBOUNCE_MS);

  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedSearch.trim()) {
          next.set('search', debouncedSearch.trim());
        } else {
          next.delete('search');
        }
        next.set('page', '1');
        return next;
      },
      { replace: true },
    );
  }, [debouncedSearch, setSearchParams]);

  const queryParams: UserListParams = useMemo(
    () => ({
      page,
      limit,
      search: searchParams.get('search') ?? undefined,
      role: roleFilter !== 'ALL' ? roleFilter : undefined,
      isActive: statusFilter === 'ALL' ? undefined : statusFilter === 'true',
      sortBy,
      sortOrder,
    }),
    [page, limit, searchParams, roleFilter, statusFilter, sortBy, sortOrder],
  );

  const usersQuery = useUsersQuery(queryParams);
  const rolesQuery = useRolesQuery();
  const createMutation = useCreateUserMutation();
  const updateMutation = useUpdateUserMutation();
  const deleteMutation = useDeleteUserMutation();

  const formDialog = useDisclosure();
  const { open: openFormDialog } = formDialog;
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [viewingUser, setViewingUser] = useState<UserRecord | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserRecord | null>(null);

  const updateUrlParam = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(updates)) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      });
    },
    [setSearchParams],
  );

  const handleExportCsv = () => {
    const items = usersQuery.data?.items ?? [];
    if (items.length === 0) return;

    const payload: CsvWorkerRequest = {
      headers: ['ID', 'Full Name', 'Email', 'Status', 'Roles', 'Created At'],
      rows: items.map((u) => [
        u.id,
        u.fullName,
        u.email,
        u.isActive ? 'Active' : 'Inactive',
        u.roles.map((r) => r.name).join('; '),
        u.createdAt,
      ]),
    };

    if (typeof Worker !== 'undefined') {
      const worker = new Worker(
        new URL('../../../core/workers/csv-export.worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (event: MessageEvent<string>) => {
        downloadBlob(new Blob([event.data], { type: 'text/csv;charset=utf-8;' }), 'users.csv');
        worker.terminate();
        toast.success('Export ready', `Exported ${items.length} user records.`);
      };
      worker.postMessage(payload);
    }
  };

  const columns: Array<ColumnDef<UserRecord, unknown>> = useMemo(
    () => [
      {
        id: 'firstName',
        accessorKey: 'fullName',
        header: 'User',
        enableSorting: true,
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.fullName}</p>
            <p className="text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      {
        id: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.map((role) => (
              <Badge key={role.id} variant="outline">
                {role.name}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        id: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? 'success' : 'secondary'}>
            {row.original.isActive ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: 'Created',
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-muted-foreground">{formatDateTime(row.original.createdAt)}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`View ${row.original.fullName}`}
              onClick={() => setViewingUser(row.original)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Button>
            {canManageUsers ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${row.original.fullName}`}
                  onClick={() => {
                    setEditingUser(row.original);
                    openFormDialog();
                  }}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${row.original.fullName}`}
                  onClick={() => setDeletingUser(row.original)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                </Button>
              </>
            ) : null}
          </div>
        ),
      },
    ],
    [canManageUsers, openFormDialog],
  );

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[{ label: t('nav.dashboard'), href: '/' }, { label: t('users.title') }]}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('users.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('users.subtitle')}</p>
          </div>
        </div>
      </div>

      <SearchFilterBar
        search={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search name or email..."
        filters={
          <>
            <Select
              value={roleFilter}
              onValueChange={(val) =>
                updateUrlParam({ role: val === 'ALL' ? null : val, page: '1' })
              }
            >
              <SelectTrigger aria-label="Filter by role" className="w-36">
                <SelectValue placeholder="All Roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Roles</SelectItem>
                {(rolesQuery.data ?? []).map((r) => (
                  <SelectItem key={r.id} value={r.name}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(val) =>
                updateUrlParam({ isActive: val === 'ALL' ? null : val, page: '1' })
              }
            >
              <SelectTrigger aria-label="Filter by status" className="w-36">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="true">Active</SelectItem>
                <SelectItem value="false">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={!usersQuery.data?.items.length}
              onClick={handleExportCsv}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('app.exportCsv')}
            </Button>

            {canManageUsers ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditingUser(null);
                  formDialog.open();
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('users.createUser')}
              </Button>
            ) : null}
          </>
        }
      />

      {usersQuery.isError ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive"
        >
          <span>Failed to load users.</span>
          <Button variant="outline" size="sm" onClick={() => void usersQuery.refetch()}>
            {t('app.retry')}
          </Button>
        </div>
      ) : null}

      <DataTable
        columns={columns}
        data={usersQuery.data?.items ?? []}
        isLoading={usersQuery.isLoading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(field, order) =>
          updateUrlParam({ sortBy: field, sortOrder: order, page: '1' })
        }
      />

      <PaginationControls
        pagination={usersQuery.data?.pagination}
        onPageChange={(nextPage) => updateUrlParam({ page: String(nextPage) })}
        onPageSizeChange={(nextLimit) => updateUrlParam({ limit: String(nextLimit), page: '1' })}
      />

      <UserFormDialog
        open={formDialog.isOpen}
        onOpenChange={formDialog.setIsOpen}
        editingUser={editingUser}
        roles={rolesQuery.data ?? []}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onCreate={async (values) => {
          await createMutation.mutateAsync(values);
        }}
        onUpdate={async (id, values) => {
          await updateMutation.mutateAsync({ id, payload: values });
        }}
      />

      <UserDetailDialog
        user={viewingUser}
        open={Boolean(viewingUser)}
        onOpenChange={(open) => {
          if (!open) setViewingUser(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingUser)}
        onOpenChange={(open) => {
          if (!open) setDeletingUser(null);
        }}
        title={t('users.deleteUserTitle')}
        description={t('users.deleteUserConfirm', { name: deletingUser?.fullName ?? '' })}
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (!deletingUser) return;
          deleteMutation.mutate(deletingUser.id, {
            onSuccess: () => setDeletingUser(null),
          });
        }}
      />
    </div>
  );
}
