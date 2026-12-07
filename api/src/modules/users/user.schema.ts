import { z } from 'zod';
import { basePaginationQuerySchema } from '@/core/http/pagination';

export const userIdParamsSchema = z.object({
  id: z.coerce.number().int().positive('Invalid user ID'),
});

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address').max(255),
  password: passwordSchema,
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  isActive: z.boolean().optional().default(true),
  roleIds: z.array(z.number().int().positive()).min(1, 'At least one role is required'),
});

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  isActive: z.boolean().optional(),
  roleIds: z.array(z.number().int().positive()).min(1).optional(),
  version: z.number().int().min(1, 'Current user version is required for optimistic locking'),
});

export const listUsersQuerySchema = basePaginationQuerySchema.extend({
  role: z.string().trim().max(64).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  sortBy: z.enum(['createdAt', 'firstName', 'email']).optional(),
});
