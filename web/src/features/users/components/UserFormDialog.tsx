import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field';
import { Input } from '@/shared/components/ui/input';
import { MultiSelect } from '@/shared/components/ui/multi-select';
import type { SelectOption } from '@/shared/types/common.types';
import {
  createUserSchema,
  updateUserSchema,
  type CreateUserFormValues,
  type UpdateUserFormValues,
} from '../schemas/user.schema';
import type { RoleOption, UserRecord } from '../types/user.types';

export interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingUser: UserRecord | null;
  roles: RoleOption[];
  isSubmitting: boolean;
  onCreate: (values: CreateUserFormValues) => Promise<void>;
  onUpdate: (id: number, values: UpdateUserFormValues & { version: number }) => Promise<void>;
}

export function UserFormDialog({
  open,
  onOpenChange,
  editingUser,
  roles,
  isSubmitting,
  onCreate,
  onUpdate,
}: UserFormDialogProps) {
  const isEditMode = Boolean(editingUser);

  const roleOptions: Array<SelectOption<number>> = roles.map((r) => ({
    label: r.name,
    value: r.id,
    description: r.description ?? undefined,
  }));

  const createForm = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      isActive: true,
      roleIds: [],
    },
  });

  const editForm = useForm<UpdateUserFormValues>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      isActive: true,
      roleIds: [],
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingUser) {
      editForm.reset({
        firstName: editingUser.firstName,
        lastName: editingUser.lastName,
        isActive: editingUser.isActive,
        roleIds: editingUser.roles.map((r) => r.id),
      });
    } else {
      const defaultRole = roles.find((r) => r.name === 'USER');
      createForm.reset({
        email: '',
        password: '',
        firstName: '',
        lastName: '',
        isActive: true,
        roleIds: defaultRole ? [defaultRole.id] : [],
      });
    }
  }, [open, editingUser, roles, createForm, editForm]);

  const handleCreateSubmit = async (values: CreateUserFormValues) => {
    await onCreate(values);
    onOpenChange(false);
  };

  const handleEditSubmit = async (values: UpdateUserFormValues) => {
    if (!editingUser) return;
    await onUpdate(editingUser.id, { ...values, version: editingUser.version });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditMode ? 'Edit User' : 'Create User'}</DialogTitle>
          <DialogDescription>
            {isEditMode
              ? `Update account details and RBAC roles for ${editingUser?.email ?? ''}.`
              : 'Provision a new enterprise user account with role assignments.'}
          </DialogDescription>
        </DialogHeader>

        {isEditMode ? (
          <form onSubmit={editForm.handleSubmit(handleEditSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="edit-firstName"
                label="First name"
                error={editForm.formState.errors.firstName?.message}
                required
              >
                <Input
                  id="edit-firstName"
                  hasError={Boolean(editForm.formState.errors.firstName)}
                  {...editForm.register('firstName')}
                />
              </FormField>

              <FormField
                id="edit-lastName"
                label="Last name"
                error={editForm.formState.errors.lastName?.message}
                required
              >
                <Input
                  id="edit-lastName"
                  hasError={Boolean(editForm.formState.errors.lastName)}
                  {...editForm.register('lastName')}
                />
              </FormField>
            </div>

            <FormField
              id="edit-roles"
              label="Assigned Roles"
              error={editForm.formState.errors.roleIds?.message}
              required
            >
              <Controller
                control={editForm.control}
                name="roleIds"
                render={({ field }) => (
                  <MultiSelect<number>
                    id="edit-roles"
                    aria-label="Assigned Roles"
                    options={roleOptions}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>

            <div className="flex items-center gap-2 pt-1">
              <Controller
                control={editForm.control}
                name="isActive"
                render={({ field }) => (
                  <Checkbox
                    id="edit-isActive"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                  />
                )}
              />
              <label htmlFor="edit-isActive" className="text-sm font-medium">
                Account active
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                Save changes
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={createForm.handleSubmit(handleCreateSubmit)} className="space-y-4">
            <FormField
              id="create-email"
              label="Email"
              error={createForm.formState.errors.email?.message}
              required
            >
              <Input
                id="create-email"
                type="email"
                placeholder="jane@enterprise.local"
                hasError={Boolean(createForm.formState.errors.email)}
                {...createForm.register('email')}
              />
            </FormField>

            <FormField
              id="create-password"
              label="Password"
              error={createForm.formState.errors.password?.message}
              hint="Min 8 chars, upper, lower, digit, and symbol"
              required
            >
              <Input
                id="create-password"
                type="password"
                hasError={Boolean(createForm.formState.errors.password)}
                {...createForm.register('password')}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="create-firstName"
                label="First name"
                error={createForm.formState.errors.firstName?.message}
                required
              >
                <Input
                  id="create-firstName"
                  hasError={Boolean(createForm.formState.errors.firstName)}
                  {...createForm.register('firstName')}
                />
              </FormField>

              <FormField
                id="create-lastName"
                label="Last name"
                error={createForm.formState.errors.lastName?.message}
                required
              >
                <Input
                  id="create-lastName"
                  hasError={Boolean(createForm.formState.errors.lastName)}
                  {...createForm.register('lastName')}
                />
              </FormField>
            </div>

            <FormField
              id="create-roles"
              label="Assigned Roles"
              error={createForm.formState.errors.roleIds?.message}
              required
            >
              <Controller
                control={createForm.control}
                name="roleIds"
                render={({ field }) => (
                  <MultiSelect<number>
                    id="create-roles"
                    aria-label="Assigned Roles"
                    options={roleOptions}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </FormField>

            <div className="flex items-center gap-2 pt-1">
              <Controller
                control={createForm.control}
                name="isActive"
                render={({ field }) => (
                  <Checkbox
                    id="create-isActive"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                  />
                )}
              />
              <label htmlFor="create-isActive" className="text-sm font-medium">
                Account active
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                Create user
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
