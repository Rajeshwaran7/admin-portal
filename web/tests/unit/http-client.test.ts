import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { HttpClient } from '@/core/api/http-client';
import { server } from '../mocks/server';

describe('HttpClient token refresh & concurrency', () => {
  it('queues concurrent 401 requests behind a single refresh call and replays them', async () => {
    const client = new HttpClient();
    client.tokenStorage.setTokens({
      accessToken: 'expired-token',
      refreshToken: 'valid-refresh',
    });

    let refreshCount = 0;
    server.use(
      http.post('*/api/v1/auth/refresh', () => {
        refreshCount += 1;
        return HttpResponse.json({
          success: true,
          data: {
            tokens: {
              accessToken: 'fresh-access-token',
              refreshToken: 'fresh-refresh-token',
            },
          },
          meta: { timestamp: new Date().toISOString() },
        });
      }),
      http.get('*/api/v1/protected-item', ({ request }) => {
        const auth = request.headers.get('authorization');
        if (auth !== 'Bearer fresh-access-token') {
          return HttpResponse.json(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          success: true,
          data: { ok: true },
          meta: { timestamp: new Date().toISOString() },
        });
      }),
    );

    const [r1, r2] = await Promise.all([
      client.get<{ ok: boolean }>('/protected-item'),
      client.get<{ ok: boolean }>('/protected-item'),
    ]);

    expect(r1.data.ok).toBe(true);
    expect(r2.data.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(client.tokenStorage.getAccessToken()).toBe('fresh-access-token');
  });

  it('prevents infinite refresh loops and notifies sessionExpired listeners on refresh failure', async () => {
    const client = new HttpClient();
    client.tokenStorage.setTokens({
      accessToken: 'expired-token',
      refreshToken: 'revoked-refresh',
    });

    const onExpired = vi.fn();
    client.onSessionExpired(onExpired);

    server.use(
      http.post('*/api/v1/auth/refresh', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Revoked' } },
          { status: 401 },
        ),
      ),
      http.get('*/api/v1/protected-item', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } },
          { status: 401 },
        ),
      ),
    );

    await expect(client.get('/protected-item')).rejects.toThrow();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(client.tokenStorage.getAccessToken()).toBeNull();
  });
});
