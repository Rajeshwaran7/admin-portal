import { API_ENDPOINTS } from '@/core/api/api-endpoints';
import { httpClient } from '@/core/api/http-client';
import type { PaginatedList, PaginationMeta } from '@/shared/types/api.types';
import type {
  CreateUserPayload,
  RoleOption,
  UpdateUserPayload,
  UserListParams,
  UserRecord,
} from '../types/user.types';

export const usersApi = {
  async list(params: UserListParams, signal?: AbortSignal): Promise<PaginatedList<UserRecord>> {
    const res = await httpClient.get<UserRecord[]>(API_ENDPOINTS.USERS.BASE, {
      params,
      signal,
    });
    const fallbackPagination: PaginationMeta = {
      mode: 'offset',
      limit: params.limit ?? 10,
      page: params.page ?? 1,
      total: res.data.length,
      totalPages: 1,
      hasNextPage: false,
    };
    return {
      items: res.data,
      pagination: res.meta.pagination ?? fallbackPagination,
    };
  },

  async listRoles(signal?: AbortSignal): Promise<RoleOption[]> {
    const res = await httpClient.get<RoleOption[]>(API_ENDPOINTS.USERS.ROLES, { signal });
    return res.data;
  },

  async getById(id: number, signal?: AbortSignal): Promise<UserRecord> {
    const res = await httpClient.get<UserRecord>(API_ENDPOINTS.USERS.BY_ID(id), { signal });
    return res.data;
  },

  async create(payload: CreateUserPayload): Promise<UserRecord> {
    const res = await httpClient.post<UserRecord, CreateUserPayload>(
      API_ENDPOINTS.USERS.BASE,
      payload,
      {
        headers: {
          'Idempotency-Key':
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `user-${Date.now()}`,
        },
      },
    );
    return res.data;
  },

  async update(id: number, payload: UpdateUserPayload): Promise<UserRecord> {
    const res = await httpClient.patch<UserRecord, UpdateUserPayload>(
      API_ENDPOINTS.USERS.BY_ID(id),
      payload,
    );
    return res.data;
  },

  async delete(id: number): Promise<void> {
    await httpClient.delete(API_ENDPOINTS.USERS.BY_ID(id));
  },
};
