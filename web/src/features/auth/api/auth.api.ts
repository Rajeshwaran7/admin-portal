import type { AuthUser } from '@/app/store/auth.slice';
import { env } from '@/config/env';
import { API_ENDPOINTS } from '@/core/api/api-endpoints';
import { httpClient } from '@/core/api/http-client';
import type { LoginFormValues } from '../schemas/auth.schema';

export interface AuthResponsePayload {
  user: AuthUser;
  tokens: {
    accessToken: string;
    refreshToken: string;
    accessTokenExpiresIn: string;
    refreshTokenExpiresIn: string;
  };
}

export const authApi = {
  async login(payload: LoginFormValues): Promise<AuthResponsePayload> {
    const res = await httpClient.post<AuthResponsePayload>(API_ENDPOINTS.AUTH.LOGIN, payload);
    httpClient.tokenStorage.setTokens({
      accessToken: res.data.tokens.accessToken,
      refreshToken: res.data.tokens.refreshToken,
    });
    return res.data;
  },

  async getMe(signal?: AbortSignal): Promise<AuthUser> {
    const res = await httpClient.get<AuthUser>(API_ENDPOINTS.AUTH.ME, { signal });
    return res.data;
  },

  async logout(): Promise<void> {
    const refreshToken = httpClient.tokenStorage.getRefreshToken();
    try {
      await httpClient.post(
        API_ENDPOINTS.AUTH.LOGOUT,
        env.VITE_AUTH_MODE === 'bearer' && refreshToken ? { refreshToken } : {},
      );
    } finally {
      httpClient.tokenStorage.clear();
    }
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }): Promise<void> {
    await httpClient.post(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, payload);
  },

  async createStreamTicket(): Promise<{ ticket: string }> {
    const res = await httpClient.post<{ ticket: string }>(API_ENDPOINTS.AUTH.STREAM_TICKET);
    return res.data;
  },
};
