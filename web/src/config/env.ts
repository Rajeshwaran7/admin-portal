import { z } from 'zod';

const envSchema = z.object({
  VITE_APP_NAME: z.string().min(1).default('Enterprise Admin Portal'),
  VITE_APP_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  VITE_API_BASE_URL: z.string().min(1).default('/api/v1'),
  VITE_API_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15_000),
  VITE_AUTH_MODE: z.enum(['bearer', 'cookie']).default('bearer'),
  VITE_ENABLE_MOCKS: z
    .enum(['true', 'false', ''])
    .optional()
    .transform((v) => v === 'true'),
  VITE_REALTIME_URL: z.string().optional().default(''),
  VITE_SENTRY_DSN: z.string().optional().default(''),
});

export type AppEnv = z.infer<typeof envSchema>;

function parseEnv(): AppEnv {
  const parsed = envSchema.safeParse(import.meta.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid frontend environment configuration: ${details}`);
  }
  return parsed.data;
}

export const env: AppEnv = parseEnv();
