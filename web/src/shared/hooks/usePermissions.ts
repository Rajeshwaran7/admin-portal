import { useCallback, useMemo } from 'react';
import { useAppSelector } from '@/app/store/hooks';
import {
  evaluateAccess,
  hasAllPermissions,
  hasAnyPermission,
  hasAnyRole,
  hasRole,
  type AccessPolicy,
} from '@/core/auth/rbac';

export function usePermissions() {
  const user = useAppSelector((state) => state.auth.user);

  const can = useCallback((policy?: AccessPolicy) => evaluateAccess(user, policy), [user]);
  const checkRole = useCallback((role: string) => hasRole(user, role), [user]);
  const checkAnyRole = useCallback((roles: readonly string[]) => hasAnyRole(user, roles), [user]);
  const checkPermission = useCallback((perm: string) => hasAllPermissions(user, [perm]), [user]);
  const checkAnyPermission = useCallback(
    (perms: readonly string[]) => hasAnyPermission(user, perms),
    [user],
  );

  return useMemo(
    () => ({
      user,
      can,
      hasRole: checkRole,
      hasAnyRole: checkAnyRole,
      hasPermission: checkPermission,
      hasAnyPermission: checkAnyPermission,
    }),
    [user, can, checkRole, checkAnyRole, checkPermission, checkAnyPermission],
  );
}
