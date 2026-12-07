import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { createAppStore } from '@/app/store/store';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import i18n from '@/shared/i18n/i18n';

function renderLoginPage() {
  const store = createAppStore();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return {
    store,
    ...render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <MemoryRouter initialEntries={['/login']}>
              <LoginPage />
            </MemoryRouter>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>,
    ),
  };
}

describe('LoginPage integration & accessibility', () => {
  it('validates fields and authenticates valid admin credentials', async () => {
    const user = userEvent.setup();
    const { store, container } = renderLoginPage();

    // Accessibility check
    const results = await axe(container);
    expect(results.violations).toHaveLength(0);

    // Submit empty form -> shows Zod validation errors
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();

    // Fill valid credentials
    await user.type(screen.getByLabelText(/email address/i), 'admin@enterprise.local');
    await user.type(screen.getByLabelText(/password/i), 'Admin@123456');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(store.getState().auth.status).toBe('authenticated');
      expect(store.getState().auth.user?.email).toBe('admin@enterprise.local');
    });
  });
});
