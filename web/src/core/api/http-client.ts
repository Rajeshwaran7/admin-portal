import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { APP_CONSTANTS } from '@/config/constants';
import { env } from '@/config/env';
import { createTokenStorage, type ITokenStorage } from '@/core/auth/token-storage';
import type { ApiSuccessResponse } from '@/shared/types/api.types';
import { API_ENDPOINTS } from './api-endpoints';
import { parseApiError } from './api-error';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  _retryAttempt?: number;
}

interface RefreshResponseData {
  tokens: {
    accessToken: string;
    refreshToken?: string;
  };
}

type SessionExpiredListener = () => void;

const AUTH_EXEMPT_PATHS = new Set<string>([
  API_ENDPOINTS.AUTH.LOGIN,
  API_ENDPOINTS.AUTH.REGISTER,
  API_ENDPOINTS.AUTH.REFRESH,
]);

function getCookieValue(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${encodeURIComponent(name)}=`));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

function isRetryableTransientError(error: AxiosError): boolean {
  if (axios.isCancel(error)) return false;
  const method = error.config?.method?.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  const status = error.response?.status ?? 0;
  return status === 0 || status === 429 || status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class HttpClient {
  public readonly instance: AxiosInstance;
  public readonly tokenStorage: ITokenStorage;

  private isRefreshing = false;
  private refreshSubscribers: Array<{
    resolve: (token: string | null) => void;
    reject: (err: unknown) => void;
  }> = [];
  private sessionExpiredListeners = new Set<SessionExpiredListener>();

  constructor() {
    this.tokenStorage = createTokenStorage(env.VITE_AUTH_MODE);
    this.instance = axios.create({
      baseURL: env.VITE_API_BASE_URL,
      timeout: env.VITE_API_TIMEOUT_MS,
      withCredentials: env.VITE_AUTH_MODE === 'cookie',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  onSessionExpired(listener: SessionExpiredListener): () => void {
    this.sessionExpiredListeners.add(listener);
    return () => {
      this.sessionExpiredListeners.delete(listener);
    };
  }

  private notifySessionExpired(): void {
    this.tokenStorage.clear();
    for (const listener of this.sessionExpiredListeners) {
      listener();
    }
  }

  private subscribeTokenRefresh(): Promise<string | null> {
    return new Promise((resolve, reject) => {
      this.refreshSubscribers.push({ resolve, reject });
    });
  }

  private flushRefreshSubscribers(token: string | null, error?: unknown): void {
    for (const sub of this.refreshSubscribers) {
      if (error !== undefined) {
        sub.reject(error);
      } else {
        sub.resolve(token);
      }
    }
    this.refreshSubscribers = [];
  }

  private async performTokenRefresh(): Promise<string | null> {
    const refreshToken = this.tokenStorage.getRefreshToken();
    if (env.VITE_AUTH_MODE === 'bearer' && !refreshToken) {
      throw new Error('No refresh token available');
    }

    const response = await axios.post<ApiSuccessResponse<RefreshResponseData>>(
      `${env.VITE_API_BASE_URL}${API_ENDPOINTS.AUTH.REFRESH}`,
      env.VITE_AUTH_MODE === 'bearer' ? { refreshToken } : {},
      {
        timeout: env.VITE_API_TIMEOUT_MS,
        withCredentials: env.VITE_AUTH_MODE === 'cookie',
      },
    );

    const nextTokens = response.data.data.tokens;
    this.tokenStorage.setTokens(nextTokens);
    return nextTokens.accessToken;
  }

  private setupInterceptors(): void {
    this.instance.interceptors.request.use((config) => {
      const accessToken = this.tokenStorage.getAccessToken();
      if (accessToken && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }

      if (!config.headers['X-Request-Id'] && typeof crypto !== 'undefined' && crypto.randomUUID) {
        config.headers['X-Request-Id'] = crypto.randomUUID();
      }

      const csrfToken = getCookieValue('XSRF-TOKEN');
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken;
      }

      return config;
    });

    this.instance.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as RetryableRequestConfig | undefined;
        if (!originalRequest) {
          return Promise.reject(parseApiError(error));
        }

        const requestUrl = originalRequest.url ?? '';
        const isAuthExempt = Array.from(AUTH_EXEMPT_PATHS).some((path) =>
          requestUrl.includes(path),
        );

        // 1. Handle 401 Unauthorized with concurrent refresh queue & infinite loop prevention
        if (error.response?.status === 401 && !originalRequest._retry && !isAuthExempt) {
          originalRequest._retry = true;

          if (this.isRefreshing) {
            try {
              const newToken = await this.subscribeTokenRefresh();
              if (newToken) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
              }
              return await this.instance(originalRequest);
            } catch (refreshErr) {
              return Promise.reject(parseApiError(refreshErr));
            }
          }

          this.isRefreshing = true;
          try {
            const newToken = await this.performTokenRefresh();
            this.flushRefreshSubscribers(newToken);
            if (newToken) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            return await this.instance(originalRequest);
          } catch (refreshErr) {
            this.flushRefreshSubscribers(null, refreshErr);
            this.notifySessionExpired();
            return Promise.reject(parseApiError(refreshErr));
          } finally {
            this.isRefreshing = false;
          }
        }

        // 2. Exponential backoff retry for transient idempotent GET/HEAD errors
        const attempt = originalRequest._retryAttempt ?? 0;
        if (isRetryableTransientError(error) && attempt < 2) {
          originalRequest._retryAttempt = attempt + 1;
          const jitterMs = Math.floor(Math.random() * 150);
          const delayMs = Math.min(2000, 250 * 2 ** attempt) + jitterMs;
          await sleep(delayMs);
          if (originalRequest.signal?.aborted) {
            return Promise.reject(parseApiError(error));
          }
          return this.instance(originalRequest);
        }

        return Promise.reject(parseApiError(error));
      },
    );
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiSuccessResponse<T>> {
    const res = await this.instance.get<ApiSuccessResponse<T>>(url, config);
    return res.data;
  }

  async post<T, TBody = unknown>(
    url: string,
    body?: TBody,
    config?: AxiosRequestConfig,
  ): Promise<ApiSuccessResponse<T>> {
    const res = await this.instance.post<ApiSuccessResponse<T>>(url, body, config);
    return res.data;
  }

  async patch<T, TBody = unknown>(
    url: string,
    body?: TBody,
    config?: AxiosRequestConfig,
  ): Promise<ApiSuccessResponse<T>> {
    const res = await this.instance.patch<ApiSuccessResponse<T>>(url, body, config);
    return res.data;
  }

  async delete<T = null>(url: string, config?: AxiosRequestConfig): Promise<ApiSuccessResponse<T>> {
    const res = await this.instance.delete<ApiSuccessResponse<T>>(url, config);
    return res.data;
  }

  async uploadFile<T>(
    url: string,
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<ApiSuccessResponse<T>> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await this.instance.post<ApiSuccessResponse<T>>(url, formData, {
      signal,
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    return res.data;
  }

  /**
   * Chunked and resumable-ready upload helper splitting large files into fixed slices.
   */
  async uploadChunkedFile(
    url: string,
    file: File,
    options?: {
      chunkSizeBytes?: number;
      startChunkIndex?: number;
      onProgress?: (percent: number, uploadedChunks: number, totalChunks: number) => void;
      signal?: AbortSignal;
    },
  ): Promise<void> {
    const chunkSize = options?.chunkSizeBytes ?? APP_CONSTANTS.CHUNK_SIZE_BYTES;
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
    const uploadId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${file.name}-${Date.now()}`;

    for (let index = options?.startChunkIndex ?? 0; index < totalChunks; index++) {
      if (options?.signal?.aborted) {
        throw new Error('Upload canceled');
      }
      const start = index * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const chunk = file.slice(start, end);

      const formData = new FormData();
      formData.append('chunk', chunk);
      formData.append('uploadId', uploadId);
      formData.append('fileName', file.name);
      formData.append('chunkIndex', String(index));
      formData.append('totalChunks', String(totalChunks));

      await this.instance.post(url, formData, {
        signal: options?.signal,
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const percent = Math.round(((index + 1) / totalChunks) * 100);
      options?.onProgress?.(percent, index + 1, totalChunks);
    }
  }
}

export const httpClient = new HttpClient();
