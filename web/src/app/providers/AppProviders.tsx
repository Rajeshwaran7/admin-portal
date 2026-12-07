import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { useAppSelector } from '@/app/store/hooks';
import { store, type AppStore } from '@/app/store/store';
import { queryClient } from '@/core/api/query-client';
import { useAuthBootstrap, useSessionStreamSync } from '@/features/auth/hooks/useAuth';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import { ToastViewport } from '@/shared/components/ui/toast';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import i18n from '@/shared/i18n/i18n';

function ThemeAndAuthInitializer({ children }: { children: ReactNode }) {
  useAuthBootstrap();
  useSessionStreamSync();
  const theme = useAppSelector((state) => state.ui.theme);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
    };

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches);
      const handler = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }

    apply(theme === 'dark');
    return undefined;
  }, [theme]);

  return <>{children}</>;
}

export function AppProviders({
  children,
  customStore = store,
}: {
  children: ReactNode;
  customStore?: AppStore;
}) {
  return (
    <ErrorBoundary>
      <Provider store={customStore}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <TooltipProvider>
              <ThemeAndAuthInitializer>
                {children}
                <ToastViewport />
              </ThemeAndAuthInitializer>
            </TooltipProvider>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>
    </ErrorBoundary>
  );
}
