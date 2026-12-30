import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const thisDir = path.dirname(fileURLToPath(import.meta.url));
const envCandidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'server/.env'),
  path.resolve(thisDir, '../../.env'),
];
for (const envFile of envCandidates) {
  if (fs.existsSync(envFile)) {
    dotenv.config({ path: envFile });
    break;
  }
}

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGINS: z.string().optional().default(''),
  PERSISTENCE_MODE: z.enum(['supabase', 'file']).optional(),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`[config] Invalid environment: ${details}`);
}

const raw = parsed.data;
const hasUrl = raw.SUPABASE_URL.trim().length > 0;
const hasKey = raw.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0;
const supabaseConfigured = hasUrl && hasKey;

const corsOrigins = raw.CORS_ORIGINS.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const config = {
  port: raw.PORT,
  host: raw.HOST,
  nodeEnv: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === 'production',
  corsOrigins,
  requestedPersistence:
    raw.PERSISTENCE_MODE ?? (supabaseConfigured ? ('supabase' as const) : ('file' as const)),
  supabase: supabaseConfigured
    ? {
        url: raw.SUPABASE_URL.trim(),
        serviceRoleKey: raw.SUPABASE_SERVICE_ROLE_KEY.trim(),
      }
    : null,
} as const;
