import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { AuthLayout } from '@/shared/layouts/AuthLayout';

export function UnauthorizedPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('auth.unauthorizedTitle'));

  return (
    <AuthLayout>
      <Card className="text-center">
        <CardHeader>
          <div className="mx-auto mb-2 rounded-full bg-warning/15 p-3 text-warning">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle>{t('auth.unauthorizedTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('auth.sessionExpired')}</p>
          <Button asChild className="w-full">
            <Link to="/login">{t('auth.signIn')}</Link>
          </Button>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}
