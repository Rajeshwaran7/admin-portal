import { Globe, LogOut, Menu, Moon, PanelLeftClose, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { setSidebarOpen, setTheme, toggleSidebarCollapsed } from '@/app/store/ui.slice';
import { APP_CONSTANTS } from '@/config/constants';
import { useLogoutMutation } from '@/features/auth/hooks/useAuth';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';

export function Topbar() {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const theme = useAppSelector((state) => state.ui.theme);
  const logoutMutation = useLogoutMutation();

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    dispatch(setTheme(next));
  };

  const toggleLanguage = () => {
    const next = i18n.language === 'es' ? 'en' : 'es';
    void i18n.changeLanguage(next);
    try {
      window.localStorage.setItem(APP_CONSTANTS.LANGUAGE_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  return (
    <header className="flex h-16 items-center justify-between border-b bg-card px-4 sm:px-6">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open navigation menu"
          className="lg:hidden"
          onClick={() => dispatch(setSidebarOpen(true))}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          aria-label="Toggle sidebar width"
          className="hidden lg:inline-flex"
          onClick={() => dispatch(toggleSidebarCollapsed())}
        >
          <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Switch language"
          onClick={toggleLanguage}
          className="gap-1.5"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
          <span className="uppercase">{i18n.language}</span>
        </Button>

        <Button variant="ghost" size="icon" aria-label="Toggle color theme" onClick={toggleTheme}>
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>

        {user ? (
          <div className="hidden items-center gap-2 border-l pl-3 sm:flex">
            <div className="text-right text-xs">
              <p className="font-medium leading-none">{user.fullName}</p>
              <p className="mt-0.5 text-muted-foreground">{user.email}</p>
            </div>
            {user.roles[0] ? <Badge variant="secondary">{user.roles[0]}</Badge> : null}
          </div>
        ) : null}

        <Button
          variant="outline"
          size="sm"
          isLoading={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t('auth.signOut')}</span>
        </Button>
      </div>
    </header>
  );
}
