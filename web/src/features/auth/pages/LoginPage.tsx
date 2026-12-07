import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { parseApiError } from '@/core/api/api-error';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { AuthLayout } from '@/shared/layouts/AuthLayout';
import { LoginForm } from '../components/LoginForm';
import { useLoginMutation } from '../hooks/useAuth';
import type { LoginFormValues } from '../schemas/auth.schema';

export function LoginPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('auth.signIn'));
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLoginMutation();

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';

  const handleSubmit = (values: LoginFormValues) => {
    loginMutation.mutate(values, {
      onSuccess: () => {
        void navigate(fromPath, { replace: true });
      },
    });
  };

  const errorMessage = loginMutation.error ? parseApiError(loginMutation.error).message : undefined;

  return (
    <AuthLayout>
      <Card>
        <CardHeader>
          <CardTitle>{t('auth.signInTitle')}</CardTitle>
          <CardDescription>{t('auth.signInSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm
            onSubmit={handleSubmit}
            isSubmitting={loginMutation.isPending}
            errorMessage={errorMessage}
          />
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Demo Admin: <code className="font-mono">admin@enterprise.local</code> /{' '}
            <code className="font-mono">Admin@123456</code>
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
