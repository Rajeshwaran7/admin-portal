import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[0-9]/, 'Must contain a digit')
  .regex(/[^A-Za-z0-9]/, 'Must contain a special character');

export const createUserSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: strongPassword,
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  isActive: z.boolean(),
  roleIds: z.array(z.number().int().positive()).min(1, 'Select at least one role'),
});

export type CreateUserFormValues = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  isActive: z.boolean(),
  roleIds: z.array(z.number().int().positive()).min(1, 'Select at least one role'),
});

export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;
