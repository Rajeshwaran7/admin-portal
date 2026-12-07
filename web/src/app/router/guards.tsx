import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/app/store/hooks';
import { evaluateAccess, type AccessPolicy } from '@/core/auth/rbac';
import { Spinner } from '@/shared/components/ui/spinner';

export function ProtectedRoute() {
  const { user, status } = useAppSelector((state) => state.auth);
  const location = useLocation();

  if (status === 'idle' || status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Verifying session" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, status } = useAppSelector((state) => state.auth);

  if (status === 'authenticated' && user) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export function PermissionRoute({
  policy,
  children,
}: {
  policy: AccessPolicy;
  children?: ReactNode;
}) {
  const user = useAppSelector((state) => state.auth.user);

  if (!evaluateAccess(user, policy)) {
    return <Navigate to="/forbidden" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
