import { http, HttpResponse } from 'msw';
import type { AuthUser } from '@/app/store/auth.slice';
import type { RoleOption, UserRecord } from '@/features/users/types/user.types';

export const mockRoles: RoleOption[] = [
  { id: 1, name: 'ADMIN', description: 'Administrator' },
  { id: 2, name: 'MANAGER', description: 'Manager' },
  { id: 3, name: 'USER', description: 'Standard user' },
];

export const mockAdminAuthUser: AuthUser = {
  id: 1,
  email: 'admin@enterprise.local',
  firstName: 'System',
  lastName: 'Administrator',
  fullName: 'System Administrator',
  isActive: true,
  roles: ['ADMIN'],
  permissions: [
    'users:read',
    'users:manage',
    'products:read',
    'products:create',
    'products:update',
    'products:delete',
  ],
  createdAt: '2026-12-01T00:00:00.000Z',
};

const initialUsersDb: UserRecord[] = [
  {
    id: 1,
    email: 'admin@enterprise.local',
    firstName: 'System',
    lastName: 'Administrator',
    fullName: 'System Administrator',
    isActive: true,
    roles: [mockRoles[0]!],
    permissions: mockAdminAuthUser.permissions,
    version: 1,
    lastLoginAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 2,
    email: 'jane@enterprise.local',
    firstName: 'Jane',
    lastName: 'Doe',
    fullName: 'Jane Doe',
    isActive: true,
    roles: [mockRoles[2]!],
    permissions: ['products:read'],
    version: 1,
    lastLoginAt: null,
    createdAt: '2026-12-02T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
  },
];

let usersDb: UserRecord[] = [...initialUsersDb];

export function resetMockUsersDb(): void {
  usersDb = [...initialUsersDb];
}

export const handlers = [
  http.post('*/api/v1/auth/login', async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    if (body.email === 'admin@enterprise.local' && body.password === 'Admin@123456') {
      return HttpResponse.json({
        success: true,
        data: {
          user: mockAdminAuthUser,
          tokens: {
            accessToken: 'mock-access-token',
            refreshToken: 'mock-refresh-token',
            accessTokenExpiresIn: '15m',
            refreshTokenExpiresIn: '7d',
          },
        },
        meta: { timestamp: new Date().toISOString() },
      });
    }

    return HttpResponse.json(
      {
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
        meta: { timestamp: new Date().toISOString() },
      },
      { status: 401 },
    );
  }),

  http.post('*/api/v1/auth/refresh', () => {
    return HttpResponse.json({
      success: true,
      data: {
        user: mockAdminAuthUser,
        tokens: {
          accessToken: 'refreshed-access-token',
          refreshToken: 'refreshed-refresh-token',
          accessTokenExpiresIn: '15m',
          refreshTokenExpiresIn: '7d',
        },
      },
      meta: { timestamp: new Date().toISOString() },
    });
  }),

  http.post('*/api/v1/auth/logout', () => {
    return HttpResponse.json({
      success: true,
      data: null,
      meta: { timestamp: new Date().toISOString() },
    });
  }),

  http.get('*/api/v1/auth/me', () => {
    return HttpResponse.json({
      success: true,
      data: mockAdminAuthUser,
      meta: { timestamp: new Date().toISOString() },
    });
  }),

  http.post('*/api/v1/auth/stream-ticket', () => {
    return HttpResponse.json({
      success: true,
      data: { ticket: 'mock-stream-ticket' },
      meta: { timestamp: new Date().toISOString() },
    });
  }),

  http.get('*/api/v1/users/roles', () => {
    return HttpResponse.json({
      success: true,
      data: mockRoles,
      meta: { timestamp: new Date().toISOString() },
    });
  }),

  http.get('*/api/v1/users', ({ request }) => {
    const url = new URL(request.url);
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const role = url.searchParams.get('role');
    const filtered = usersDb.filter((u) => {
      if (
        search &&
        !u.fullName.toLowerCase().includes(search) &&
        !u.email.toLowerCase().includes(search)
      ) {
        return false;
      }
      if (role && !u.roles.some((r) => r.name === role)) {
        return false;
      }
      return true;
    });

    return HttpResponse.json({
      success: true,
      data: filtered,
      meta: {
        timestamp: new Date().toISOString(),
        pagination: {
          mode: 'offset',
          page: 1,
          limit: 10,
          total: filtered.length,
          totalPages: 1,
          hasNextPage: false,
        },
      },
    });
  }),

  http.post('*/api/v1/users', async ({ request }) => {
    const body = (await request.json()) as {
      email: string;
      firstName: string;
      lastName: string;
      isActive: boolean;
      roleIds: number[];
    };

    const created: UserRecord = {
      id: usersDb.length + 10,
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      fullName: `${body.firstName} ${body.lastName}`,
      isActive: body.isActive,
      roles: mockRoles.filter((r) => body.roleIds.includes(r.id)),
      permissions: ['products:read'],
      version: 1,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    usersDb = [created, ...usersDb];
    return HttpResponse.json(
      { success: true, data: created, meta: { timestamp: new Date().toISOString() } },
      { status: 201 },
    );
  }),

  http.delete('*/api/v1/users/:id', ({ params }) => {
    const id = Number(params.id);
    usersDb = usersDb.filter((u) => u.id !== id);
    return HttpResponse.json({
      success: true,
      data: null,
      meta: { timestamp: new Date().toISOString() },
    });
  }),
];
