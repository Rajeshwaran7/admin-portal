export interface CreateUserDto {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  roleIds: number[];
}

export interface UpdateUserDto {
  firstName?: string;
  lastName?: string;
  isActive?: boolean;
  roleIds?: number[];
  version: number;
}

export interface UserQueryDto {
  page: number;
  limit: number;
  cursor?: number;
  search?: string;
  role?: string;
  isActive?: boolean;
  sortBy?: 'createdAt' | 'firstName' | 'email';
  sortOrder: 'asc' | 'desc';
}

export interface RoleOptionDto {
  id: number;
  name: string;
  description: string | null;
}

export interface UserResponseDto {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  isActive: boolean;
  roles: RoleOptionDto[];
  permissions: string[];
  version: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}
