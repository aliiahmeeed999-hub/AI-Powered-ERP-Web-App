import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { z } from "zod";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
dotenv.config({ path: path.join(projectRoot, ".env") });

function trimOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().optional().transform(trimOptional),
  SMTP_HOST: z.string().optional().transform(trimOptional),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().transform(trimOptional),
  SMTP_PASSWORD: z.string().optional().transform(trimOptional),
  SMTP_FROM: z.string().default("noreply@infojob.ma"),
  JWT_SECRET: z.string().min(16).optional().transform(trimOptional),
  JWT_REFRESH_SECRET: z.string().min(16).optional().transform(trimOptional),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  OPENAI_API_KEY: z.string().optional().transform(trimOptional),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  REDIS_URL: z.string().optional().transform(trimOptional),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  STORAGE_PROVIDER: z.string().default("local"),
  STORAGE_LOCAL_PATH: z.string().default("./storage/uploads"),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();

export const isPostgresEnabled = Boolean(env.DATABASE_URL);

export const isOpenAIConfigured = Boolean(env.OPENAI_API_KEY);

export const isSmtpConfigured = Boolean(env.SMTP_HOST?.trim());

export function requireJwtSecrets(): { accessSecret: string; refreshSecret: string } {
  if (!env.JWT_SECRET || !env.JWT_REFRESH_SECRET) {
    throw new Error("JWT_SECRET and JWT_REFRESH_SECRET are required when DATABASE_URL is set");
  }
  return { accessSecret: env.JWT_SECRET, refreshSecret: env.JWT_REFRESH_SECRET };
}

export function validateProductionEnv(): void {
  if (env.NODE_ENV !== "production") return;

  if (!env.DATABASE_URL) {
    throw new Error("Production requires DATABASE_URL (PostgreSQL)");
  }

  if (!isSmtpConfigured) {
    console.warn("SMTP_HOST not set — email-dependent features (password reset, notifications) are disabled");
  }

  if (env.SMTP_HOST && (!env.SMTP_USER || !env.SMTP_PASSWORD)) {
    console.warn("SMTP_USER/SMTP_PASSWORD not set — only use unauthenticated relays in trusted environments");
  }

  const weak = (value: string | undefined) =>
    !value || value.includes("change-me") || value.length < 32;

  if (weak(env.JWT_SECRET) || weak(env.JWT_REFRESH_SECRET)) {
    throw new Error("Production requires strong JWT_SECRET and JWT_REFRESH_SECRET (32+ chars)");
  }
}
