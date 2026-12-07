import { useCallback, useMemo } from 'react';
import { useAppDispatch } from '@/app/store/hooks';
import { dismissToast, pushToast, type ToastVariant } from '@/app/store/ui.slice';

export function useToast() {
  const dispatch = useAppDispatch();

  const notify = useCallback(
    (params: { title: string; description?: string; variant?: ToastVariant }) => {
      dispatch(
        pushToast({
          title: params.title,
          description: params.description,
          variant: params.variant ?? 'default',
        }),
      );
    },
    [dispatch],
  );

  const success = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'success' }),
    [notify],
  );

  const error = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'error' }),
    [notify],
  );

  const warning = useCallback(
    (title: string, description?: string) => notify({ title, description, variant: 'warning' }),
    [notify],
  );

  const dismiss = useCallback((id: string) => dispatch(dismissToast(id)), [dispatch]);

  return useMemo(
    () => ({ notify, success, error, warning, dismiss }),
    [notify, success, error, warning, dismiss],
  );
}
