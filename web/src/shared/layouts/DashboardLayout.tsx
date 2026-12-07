import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import { Spinner } from '@/shared/components/ui/spinner';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function DashboardLayout() {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main-content" className="flex-1 p-4 sm:p-6">
          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="flex min-h-[240px] items-center justify-center">
                  <Spinner label="Loading page" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
