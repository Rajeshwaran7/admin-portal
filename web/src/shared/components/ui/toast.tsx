import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { dismissToast, type ToastItem, type ToastVariant } from '@/app/store/ui.slice';
import { cn } from '@/shared/utils/cn';

const VARIANT_STYLES: Record<ToastVariant, string> = {
  default: 'border bg-card text-card-foreground',
  success: 'border-success/40 bg-card text-foreground',
  warning: 'border-warning/50 bg-card text-foreground',
  error: 'border-destructive/50 bg-card text-foreground',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success')
    return <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />;
  if (variant === 'warning')
    return <TriangleAlert className="h-5 w-5 text-warning" aria-hidden="true" />;
  if (variant === 'error')
    return <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />;
  return <Info className="h-5 w-5 text-primary" aria-hidden="true" />;
}

function ToastCard({ toast }: { toast: ToastItem }) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      dispatch(dismissToast(toast.id));
    }, toast.durationMs ?? 4500);
    return () => window.clearTimeout(timer);
  }, [dispatch, toast.id, toast.durationMs]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg p-4 shadow-lg',
        VARIANT_STYLES[toast.variant],
      )}
    >
      <ToastIcon variant={toast.variant} />
      <div className="flex-1 text-sm">
        <p className="font-semibold">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => dispatch(dismissToast(toast.id))}
        className="rounded-sm p-1 text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const toasts = useAppSelector((state) => state.ui.toasts);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
