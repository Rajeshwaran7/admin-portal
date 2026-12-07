import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks';
import { setTheme, type ThemeMode } from '@/app/store/ui.slice';
import { APP_CONSTANTS } from '@/config/constants';
import { useChangePasswordMutation } from '@/features/auth/hooks/useAuth';
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from '@/features/auth/schemas/auth.schema';
import { Breadcrumbs } from '@/shared/components/ui/breadcrumb';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { DatePicker } from '@/shared/components/ui/date-picker';
import { FileUpload } from '@/shared/components/ui/file-upload';
import { FormField } from '@/shared/components/ui/form-field';
import { Input } from '@/shared/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/shared/components/ui/radio-group';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { useToast } from '@/shared/hooks/useToast';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle(t('settings.title'));
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);
  const toast = useToast();
  const changePasswordMutation = useChangePasswordMutation();
  const [effectiveDate, setEffectiveDate] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  const handlePasswordSubmit = (values: ChangePasswordFormValues) => {
    changePasswordMutation.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      { onSuccess: () => reset() },
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[{ label: t('nav.dashboard'), href: '/' }, { label: t('settings.title') }]}
        />
        <h1 className="text-2xl font-bold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.subtitle')}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {t('settings.theme')} & {t('settings.language')}
            </CardTitle>
            <CardDescription>Customize workspace appearance and localization</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('settings.theme')}</p>
              <RadioGroup
                value={theme}
                onValueChange={(val) => dispatch(setTheme(val as ThemeMode))}
                className="flex gap-4"
              >
                {(['light', 'dark', 'system'] as const).map((mode) => (
                  <label key={mode} className="flex items-center gap-2 text-sm capitalize">
                    <RadioGroupItem value={mode} />
                    {mode}
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">{t('settings.language')}</p>
              <div className="flex gap-2">
                {(['en', 'es'] as const).map((lng) => (
                  <Button
                    key={lng}
                    type="button"
                    variant={i18n.language === lng ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => {
                      void i18n.changeLanguage(lng);
                      try {
                        window.localStorage.setItem(APP_CONSTANTS.LANGUAGE_STORAGE_KEY, lng);
                      } catch {
                        // Ignore
                      }
                    }}
                  >
                    {lng === 'en' ? 'English' : 'Español'}
                  </Button>
                ))}
              </div>
            </div>

            <FormField id="effective-date" label="Audit Report Effective Date">
              <DatePicker id="effective-date" value={effectiveDate} onChange={setEffectiveDate} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Updating your password revokes all active refresh tokens
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(handlePasswordSubmit)} className="space-y-4">
              <FormField
                id="cp-current"
                label="Current Password"
                error={errors.currentPassword?.message}
                required
              >
                <Input id="cp-current" type="password" {...register('currentPassword')} />
              </FormField>
              <FormField
                id="cp-new"
                label="New Password"
                error={errors.newPassword?.message}
                required
              >
                <Input id="cp-new" type="password" {...register('newPassword')} />
              </FormField>
              <FormField
                id="cp-confirm"
                label="Confirm New Password"
                error={errors.confirmPassword?.message}
                required
              >
                <Input id="cp-confirm" type="password" {...register('confirmPassword')} />
              </FormField>
              <Button type="submit" isLoading={changePasswordMutation.isPending}>
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Bulk Import / Document Upload</CardTitle>
            <CardDescription>
              Client-side MIME/size validation paired with chunked upload helper
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FileUpload
              onFilesSelected={(files) =>
                toast.success('Files validated', `${files.length} file(s) ready for upload.`)
              }
              onValidationError={(msg) => toast.error('Invalid file', msg)}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
