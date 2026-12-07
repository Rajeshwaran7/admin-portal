import { LayoutDashboard, Package, Settings, ShieldCheck, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { setSidebarOpen } from '@/app/store/ui.slice';
import { env } from '@/config/env';
import { NAVIGATION_ITEMS, type NavIconName } from '@/config/navigation';
import { usePermissions } from '@/shared/hooks/usePermissions';
import { cn } from '@/shared/utils/cn';

function NavIcon({ name }: { name: NavIconName }) {
  if (name === 'dashboard')
    return <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (name === 'users') return <Users className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (name === 'products') return <Package className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function Sidebar() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { can } = usePermissions();
  const { sidebarOpen, sidebarCollapsed } = useAppSelector((state) => state.ui);

  const visibleItems = NAVIGATION_ITEMS.filter((item) => can(item.access));

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          {!sidebarCollapsed ? (
            <span className="truncate text-sm font-semibold">{env.VITE_APP_NAME}</span>
          ) : null}
        </div>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => dispatch(setSidebarOpen(false))}
          className="rounded-md p-1 text-muted-foreground hover:text-foreground lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
        {visibleItems.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/'}
            onClick={() => dispatch(setSidebarOpen(false))}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              )
            }
          >
            <NavIcon name={item.icon} />
            {!sidebarCollapsed ? <span className="truncate">{t(item.labelKey)}</span> : null}
          </NavLink>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => dispatch(setSidebarOpen(false))}
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 border-r bg-card transition-all lg:static lg:z-auto lg:block',
          sidebarOpen ? 'block w-64' : 'hidden lg:block',
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-64',
        )}
      >
        {navContent}
      </aside>
    </>
  );
}
