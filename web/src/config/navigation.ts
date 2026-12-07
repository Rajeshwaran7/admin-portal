import type { AccessPolicy } from '@/core/auth/rbac';

export type NavIconName = 'dashboard' | 'users' | 'products' | 'settings';

export interface NavItemConfig {
  id: string;
  labelKey: string;
  path: string;
  icon: NavIconName;
  access?: AccessPolicy;
}

export const NAVIGATION_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    labelKey: 'nav.dashboard',
    path: '/',
    icon: 'dashboard',
  },
  {
    id: 'users',
    labelKey: 'nav.users',
    path: '/users',
    icon: 'users',
    access: { permissions: ['users:read'] },
  },
  {
    id: 'products',
    labelKey: 'nav.products',
    path: '/products',
    icon: 'products',
    access: { permissions: ['products:read'] },
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    path: '/settings',
    icon: 'settings',
  },
];
