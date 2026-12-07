import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseApiError } from '@/core/api/api-error';
import { userKeys } from '@/core/api/query-keys';
import { useToast } from '@/shared/hooks/useToast';
import type { PaginatedList } from '@/shared/types/api.types';
import { usersApi } from '../api/users.api';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UserListParams,
  UserRecord,
} from '../types/user.types';

export function useUsersQuery(params: UserListParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: ({ signal }) => usersApi.list(params, signal),
    placeholderData: keepPreviousData,
  });
}

export function useRolesQuery() {
  return useQuery({
    queryKey: userKeys.roles(),
    queryFn: ({ signal }) => usersApi.listRoles(signal),
    staleTime: 5 * 60_000,
  });
}

export function useCreateUserMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (payload: CreateUserPayload) => usersApi.create(payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
      toast.success('User created', `${created.fullName} (${created.email}) has been added.`);
    },
    onError: (err) => {
      toast.error('Failed to create user', parseApiError(err).message);
    },
  });
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserPayload }) =>
      usersApi.update(id, payload),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: userKeys.lists() });
      const previousLists = queryClient.getQueriesData<PaginatedList<UserRecord>>({
        queryKey: userKeys.lists(),
      });

      for (const [key, snapshot] of previousLists) {
        if (!snapshot) continue;
        queryClient.setQueryData<PaginatedList<UserRecord>>(key, {
          ...snapshot,
          items: snapshot.items.map((u) =>
            u.id === id
              ? {
                  ...u,
                  firstName: payload.firstName ?? u.firstName,
                  lastName: payload.lastName ?? u.lastName,
                  fullName:
                    `${payload.firstName ?? u.firstName} ${payload.lastName ?? u.lastName}`.trim(),
                  isActive: payload.isActive ?? u.isActive,
                }
              : u,
          ),
        });
      }

      return { previousLists };
    },
    onError: (err, _vars, context) => {
      if (context?.previousLists) {
        for (const [key, snapshot] of context.previousLists) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error('Failed to update user', parseApiError(err).message);
    },
    onSuccess: (updated) => {
      toast.success('User updated', `${updated.fullName} has been updated.`);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
}

export function useDeleteUserMutation() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (id: number) => usersApi.delete(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: userKeys.lists() });
      const previousLists = queryClient.getQueriesData<PaginatedList<UserRecord>>({
        queryKey: userKeys.lists(),
      });

      for (const [key, snapshot] of previousLists) {
        if (!snapshot) continue;
        queryClient.setQueryData<PaginatedList<UserRecord>>(key, {
          ...snapshot,
          items: snapshot.items.filter((u) => u.id !== id),
        });
      }

      return { previousLists };
    },
    onError: (err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, snapshot] of context.previousLists) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error('Failed to delete user', parseApiError(err).message);
    },
    onSuccess: () => {
      toast.success('User deleted', 'The account has been soft-deleted.');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
}
