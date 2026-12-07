import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { createAppStore } from '@/app/store/store';
import { UsersPage } from '@/features/users/pages/UsersPage';
import { ToastViewport } from '@/shared/components/ui/toast';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import i18n from '@/shared/i18n/i18n';
import { mockAdminAuthUser, resetMockUsersDb } from '../mocks/handlers';

function renderUsersPage(permissions = mockAdminAuthUser.permissions) {
  const store = createAppStore({
    auth: {
      user: { ...mockAdminAuthUser, permissions },
      status: 'authenticated',
      sessionExpired: false,
      sessionRevocationReason: null,
    },
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={i18n}>
          <TooltipProvider>
            <MemoryRouter initialEntries={['/users']}>
              <UsersPage />
              <ToastViewport />
            </MemoryRouter>
          </TooltipProvider>
        </I18nextProvider>
      </QueryClientProvider>
    </Provider>,
  );
}

describe('UsersPage CRUD, RBAC, and accessibility integration', () => {
  beforeEach(() => {
    resetMockUsersDb();
  });

  it('lists users, supports debounced search, deletes a user with confirmation, and passes a11y', async () => {
    const user = userEvent.setup();
    const { container } = renderUsersPage();

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('System Administrator')).toBeInTheDocument();

    const a11y = await axe(container);
    expect(a11y.violations).toHaveLength(0);

    // Search filters down to Jane
    const searchInput = screen.getByPlaceholderText(/search name or email/i);
    await user.type(searchInput, 'Jane');

    await waitFor(() => {
      expect(screen.queryByText('System Administrator')).not.toBeInTheDocument();
      expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    });

    // Clear search and delete Jane via ConfirmDialog
    await user.clear(searchInput);
    expect(await screen.findByText('System Administrator')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /delete jane doe/i }));
    expect(await screen.findByText(/delete user account/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^confirm$/i }));

    await waitFor(() => {
      expect(screen.queryByText('Jane Doe')).not.toBeInTheDocument();
    });
  });

  it('hides create/edit/delete controls for read-only users without users:manage permission', async () => {
    renderUsersPage(['users:read']);

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add user/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete jane doe/i })).not.toBeInTheDocument();
  });
});
