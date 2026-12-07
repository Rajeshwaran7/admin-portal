import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { APP_CONSTANTS } from '@/config/constants';
import { errorReporter } from '@/core/observability/error-reporter';
import { ApiClientError } from './api-error';

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ApiClientError && (error.isCanceled || error.statusCode === 401)) {
          return;
        }
        errorReporter.captureException(error, { layer: 'react-query' });
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        errorReporter.captureException(error, { layer: 'react-query-mutation' });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: APP_CONSTANTS.QUERY_STALE_TIME_MS,
        gcTime: APP_CONSTANTS.QUERY_GC_TIME_MS,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiClientError) {
            if (error.isCanceled || (error.statusCode >= 400 && error.statusCode < 500)) {
              return false;
            }
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export const queryClient = createAppQueryClient();
