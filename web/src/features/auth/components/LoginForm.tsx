import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/app/store/hooks';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field';
import { Input } from '@/shared/components/ui/input';
import { loginSchema, type LoginFormValues } from '../schemas/auth.schema';

export interface LoginFormProps {
  onSubmit: (values: LoginFormValues) => void;
  isSubmitting: boolean;
  errorMessage?: string;
}

export function LoginForm({ onSubmit, isSubmitting, errorMessage }: LoginFormProps) {
  const { t } = useTranslation();
  const sessionExpired = useAppSelector((state) => state.auth.sessionExpired);
  const revocationReason = useAppSelector((state) => state.auth.sessionRevocationReason);

  const sessionAlertMessage =
    revocationReason === 'USER_DELETED'
      ? t('auth.sessionRevokedUserDeleted')
      : revocationReason === 'USER_DEACTIVATED'
        ? t('auth.sessionRevokedUserDeactivated')
        : revocationReason
          ? t('auth.sessionRevokedGeneric')
          : t('auth.sessionExpired');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {sessionExpired ? (
        <div
          role="alert"
          className="rounded-md border border-warning/60 bg-warning/10 p-3 text-xs text-foreground"
        >
          {sessionAlertMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-xs text-destructive"
        >
          {errorMessage}
        </div>
      ) : null}

      <FormField id="login-email" label={t('auth.email')} error={errors.email?.message} required>
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="admin@enterprise.local"
          hasError={Boolean(errors.email)}
          {...register('email')}
        />
      </FormField>

      <FormField
        id="login-password"
        label={t('auth.password')}
        error={errors.password?.message}
        required
      >
        <Input
          id="login-password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          hasError={Boolean(errors.password)}
          {...register('password')}
        />
      </FormField>

      <Button type="submit" className="w-full" isLoading={isSubmitting}>
        {t('auth.signIn')}
      </Button>
    </form>
  );
}
