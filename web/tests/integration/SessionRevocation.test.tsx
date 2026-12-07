import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProtectedRoute, PublicOnlyRoute } from '@/app/router/guards';
import { createAppStore } from '@/app/store/store';
import { httpClient } from '@/core/api/http-client';
import { useSessionStreamSync } from '@/features/auth/hooks/useAuth';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ToastViewport } from '@/shared/components/ui/toast';
import i18n from '@/shared/i18n/i18n';
import { mockAdminAuthUser } from '../mocks/handlers';

class MockEventSource {
  static instances: MockEventSource[] = [];
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  closed = false;

  constructor(
    public readonly url: string,
    public readonly init?: EventSourceInit,
  ) {
    MockEventSource.instances.push(this);
  }

  emitMessage(data: unknown): void {
    this.onmessage?.(new MessageEvent<string>('message', { data: JSON.stringify(data) }));
  }

  close(): void {
    this.closed = true;
  }
}

function StreamSyncHarness() {
  useSessionStreamSync();
  return <div>Authenticated Workspace</div>;
}

describe('Live browser session revocation integration', () => {
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource;
    httpClient.tokenStorage.setTokens({
      accessToken: 'active-token',
      refreshToken: 'active-refresh',
    });
  });

  afterEach(() => {
    globalThis.EventSource = originalEventSource;
    httpClient.tokenStorage.clear();
  });

  it('clears tokens, logs out, and redirects to /login with reason when SESSION_REVOKED arrives over SSE', async () => {
    const store = createAppStore({
      auth: {
        user: mockAdminAuthUser,
        status: 'authenticated',
        sessionExpired: false,
        sessionRevocationReason: null,
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>
            <MemoryRouter initialEntries={['/dashboard']}>
              <Routes>
                <Route element={<PublicOnlyRoute />}>
                  <Route path="/login" element={<LoginPage />} />
                </Route>
                <Route element={<ProtectedRoute />}>
                  <Route path="/dashboard" element={<StreamSyncHarness />} />
                </Route>
              </Routes>
              <ToastViewport />
            </MemoryRouter>
          </I18nextProvider>
        </QueryClientProvider>
      </Provider>,
    );

    expect(screen.getByText('Authenticated Workspace')).toBeInTheDocument();

    await waitFor(() => {
      expect(MockEventSource.instances).toHaveLength(1);
    });

    const sse = MockEventSource.instances[0]!;
    expect(sse.url).toContain('/api/v1/auth/events?ticket=mock-stream-ticket');

    act(() => {
      sse.emitMessage({
        type: 'SESSION_REVOKED',
        payload: { userId: mockAdminAuthUser.id, reason: 'USER_DELETED' },
        timestamp: new Date().toISOString(),
      });
    });

    expect(
      await screen.findByText(/your account was deleted by an administrator/i),
    ).toBeInTheDocument();
    expect(httpClient.tokenStorage.getAccessToken()).toBeNull();
    expect(httpClient.tokenStorage.getRefreshToken()).toBeNull();
    expect(store.getState().auth.status).toBe('unauthenticated');
    expect(store.getState().auth.sessionExpired).toBe(true);
    expect(store.getState().auth.sessionRevocationReason).toBe('USER_DELETED');
    expect(sse.closed).toBe(true);
  });
});
