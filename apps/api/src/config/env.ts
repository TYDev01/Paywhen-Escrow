import { z } from "zod";

/**
 * Environment validation. The app refuses to boot with invalid/missing config
 * (spec §23 "environment configuration validation"). Secrets are required and
 * must not fall back to insecure defaults in production.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    API_GLOBAL_PREFIX: z.string().default("api"),
    CORS_ORIGINS: z.string().default("http://localhost:3000"),
    // Public URL of the web app, used in emailed links. Defaults to the first CORS origin.
    WEB_APP_URL: z.string().url().optional(),
    // Express "trust proxy": "false", "true" or a hop count. Set to 1 behind a
    // single reverse proxy (e.g. Railway) so req.ip is the real client address.
    TRUST_PROXY: z
      .string()
      .default("false")
      .refine((v) => v === "true" || v === "false" || /^\d+$/.test(v), "Use true, false or a hop count"),
    // Serve the OpenAPI docs at /api/docs. Defaults to on outside production.
    ENABLE_API_DOCS: z.enum(["true", "false"]).optional(),
    // Refresh-token cookie. Use "none" (HTTPS only) when the web app and the API
    // are on different sites; "lax" when they share a site (app.x.com + api.x.com).
    COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
    COOKIE_SECURE: z.enum(["true", "false"]).optional(),

    DATABASE_URL: z.string().url(),
    REDIS_URL: z.string().url().optional(),

    JWT_ACCESS_SECRET: z.string().min(16),
    JWT_REFRESH_SECRET: z.string().min(16),
    JWT_ACCESS_TTL: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL: z.coerce.number().int().positive().default(1_209_600),

    PAYMENTS_PROVIDER: z.enum(["none", "sandbox", "stripe"]).default("none"),
    // The sandbox provider creates test money. It is refused in production unless
    // this is explicitly set (e.g. for a public demo deployment).
    ALLOW_SANDBOX_IN_PRODUCTION: z.enum(["true", "false"]).default("false"),
    // Escrows above this amount (NGN minor units) need a KYC-verified seller.
    KYC_REQUIRED_ABOVE_MINOR: z.coerce.bigint().nonnegative().default(1_000_000_00n),
    // Background settlement sweep (auto-release after inspection, expiry).
    SETTLEMENT_SWEEP_INTERVAL_MS: z.coerce.number().int().nonnegative().default(300_000),
    // Unpaid escrows untouched for this many days expire.
    ESCROW_EXPIRY_DAYS: z.coerce.number().int().positive().default(30),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),

    KYC_PROVIDER: z.string().default("none"),
    KYC_DOCUMENT_KEY: z.preprocess(
      (value) => value === "" ? undefined : value,
      z.string().regex(/^[A-Za-z0-9+/]{43}=$/, "Use a base64-encoded 32-byte key").optional(),
    ),
    MAIL_TRANSPORT: z.enum(["log", "smtp", "brevo"]).default("log"),
    SMTP_URL: z.string().optional(),
    BREVO_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().default("Escrow <no-reply@example.com>"),

    STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENTS_PROVIDER === "stripe") {
      if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are required when PAYMENTS_PROVIDER=stripe",
        });
      }
    }
    if (env.MAIL_TRANSPORT === "brevo" && !env.BREVO_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "BREVO_API_KEY is required when MAIL_TRANSPORT=brevo",
      });
    }
    if (env.COOKIE_SAMESITE === "none" && env.COOKIE_SECURE === "false") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "COOKIE_SAMESITE=none requires secure cookies (leave COOKIE_SECURE unset or true)",
      });
    }
    if (env.NODE_ENV === "production") {
      for (const [name, value] of [
        ["JWT_ACCESS_SECRET", env.JWT_ACCESS_SECRET],
        ["JWT_REFRESH_SECRET", env.JWT_REFRESH_SECRET],
      ] as const) {
        if (value.length < 32 || /change-me|secret|password|example/i.test(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${name} must be a random value of at least 32 characters in production (openssl rand -base64 48)`,
          });
        }
      }
      if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different in production",
        });
      }
      if (env.PAYMENTS_PROVIDER === "sandbox" && env.ALLOW_SANDBOX_IN_PRODUCTION !== "true") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "PAYMENTS_PROVIDER=sandbox creates test money and is refused in production. " +
            "Set ALLOW_SANDBOX_IN_PRODUCTION=true only for a demo deployment.",
        });
      }
    }
  });

export type Env = z.infer<typeof schema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}
