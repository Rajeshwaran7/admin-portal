import type { BaseListParams } from '@/shared/types/api.types';

export interface RoleOption {
  id: number;
  name: string;
  description: string | null;
}

export interface UserRecord {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  isActive: boolean;
  roles: RoleOption[];
  permissions: string[];
  version: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserListParams extends BaseListParams {
  role?: string;
  isActive?: boolean;
  sortBy?: 'createdAt' | 'firstName' | 'email';
}

export interface CreateUserPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roleIds: number[];
}

export interface UpdateUserPayload {
  firstName?: string;
  lastName?: string;
  isActive?: boolean;
  roleIds?: number[];
  version: number;
}
