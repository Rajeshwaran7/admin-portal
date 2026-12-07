import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAuthSession, setAuthenticatedUser, setAuthLoading } from '@/app/store/auth.slice';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { env } from '@/config/env';
import { API_ENDPOINTS } from '@/core/api/api-endpoints';
import { parseApiError } from '@/core/api/api-error';
import { httpClient } from '@/core/api/http-client';
import { authKeys } from '@/core/api/query-keys';
import { RealtimeClient } from '@/core/api/realtime.client';
import { broadcastAuthEvent, subscribeAuthBroadcast } from '@/core/auth/auth-broadcast';
import { useToast } from '@/shared/hooks/useToast';
import { authApi } from '../api/auth.api';
import type { LoginFormValues } from '../schemas/auth.schema';

interface SessionEventPayload {
  userId?: number;
  reason?: string;
}

export function useAuthBootstrap(): void {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribeHttp = httpClient.onSessionExpired(() => {
      queryClient.clear();
      dispatch(clearAuthSession({ expired: true }));
      broadcastAuthEvent({ type: 'REVOKED' });
    });

    const unsubscribeBroadcast = subscribeAuthBroadcast((event) => {
      if (event.type === 'LOGOUT') {
        httpClient.tokenStorage.clear();
        queryClient.clear();
        dispatch(clearAuthSession());
        return;
      }
      if (event.type === 'REVOKED') {
        httpClient.tokenStorage.clear();
        queryClient.clear();
        dispatch(clearAuthSession({ expired: true, reason: event.reason }));
        return;
      }
      if (event.type === 'PERMISSIONS_UPDATED') {
        void authApi
          .getMe()
          .then((user) => {
            dispatch(setAuthenticatedUser(user));
            void queryClient.invalidateQueries();
          })
          .catch(() => undefined);
      }
    });

    const controller = new AbortController();
    const hasRefresh =
      env.VITE_AUTH_MODE === 'cookie' || Boolean(httpClient.tokenStorage.getRefreshToken());

    if (!hasRefresh && !httpClient.tokenStorage.getAccessToken()) {
      dispatch(clearAuthSession());
      return () => {
        unsubscribeHttp();
        unsubscribeBroadcast();
      };
    }

    dispatch(setAuthLoading());
    authApi
      .getMe(controller.signal)
      .then((user) => {
        dispatch(setAuthenticatedUser(user));
      })
      .catch(() => {
        dispatch(clearAuthSession());
      });

    return () => {
      controller.abort();
      unsubscribeHttp();
      unsubscribeBroadcast();
    };
  }, [dispatch, queryClient]);
}

export function useSessionStreamSync(): void {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const toast = useToast();
  const status = useAppSelector((state) => state.auth.status);
  const userId = useAppSelector((state) => state.auth.user?.id);

  useEffect(() => {
    if (status !== 'authenticated' || !userId || env.VITE_ENABLE_MOCKS) {
      return undefined;
    }

    let lastVisibilityCheckAt = Date.now();
    const onVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastVisibilityCheckAt < 10_000) return;
      lastVisibilityCheckAt = now;
      void authApi
        .getMe()
        .then((user) => {
          dispatch(setAuthenticatedUser(user));
        })
        .catch(() => undefined);
    };

    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    if (typeof EventSource === 'undefined') {
      return () => {
        window.removeEventListener('focus', onVisibilityOrFocus);
        document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      };
    }

    const client = new RealtimeClient(async () => {
      const { ticket } = await authApi.createStreamTicket();
      return `${env.VITE_API_BASE_URL}${API_ENDPOINTS.AUTH.EVENTS}?ticket=${encodeURIComponent(ticket)}`;
    }, 'sse');

    const unsubscribe = client.subscribe<SessionEventPayload>((message) => {
      if (message.type === 'SESSION_REVOKED') {
        const reason = message.payload?.reason;
        httpClient.tokenStorage.clear();
        queryClient.clear();
        dispatch(clearAuthSession({ expired: true, reason }));
        broadcastAuthEvent({ type: 'REVOKED', reason });
        toast.error(
          'Access revoked',
          'Your session was terminated because your account access changed.',
        );
        client.disconnect();
        return;
      }

      if (message.type === 'PERMISSIONS_UPDATED') {
        broadcastAuthEvent({ type: 'PERMISSIONS_UPDATED' });
        void authApi
          .getMe()
          .then((user) => {
            dispatch(setAuthenticatedUser(user));
            void queryClient.invalidateQueries();
            toast.notify({
              title: 'Permissions updated',
              description: 'Your account permissions have been refreshed.',
            });
          })
          .catch(() => undefined);
      }
    });

    client.connect();

    return () => {
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      unsubscribe();
      client.disconnect();
    };
  }, [dispatch, queryClient, status, toast, userId]);
}

export function useLoginMutation() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (values: LoginFormValues) => authApi.login(values),
    onSuccess: (data) => {
      dispatch(setAuthenticatedUser(data.user));
      queryClient.setQueryData(authKeys.me(), data.user);
      toast.success('Welcome back', `Signed in as ${data.user.fullName}`);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      toast.error('Sign in failed', apiErr.message);
    },
  });
}

export function useLogoutMutation() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSettled: () => {
      dispatch(clearAuthSession());
      queryClient.clear();
      broadcastAuthEvent({ type: 'LOGOUT' });
      void navigate('/login', { replace: true });
    },
  });
}

export function useChangePasswordMutation() {
  const toast = useToast();

  return useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(payload),
    onSuccess: () => {
      toast.success('Password updated', 'All other active sessions have been revoked.');
    },
    onError: (err) => {
      toast.error('Failed to change password', parseApiError(err).message);
    },
  });
}
