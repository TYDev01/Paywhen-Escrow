import { describe, it, expect } from "vitest";
import { validateEnv } from "./env";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  JWT_ACCESS_SECRET: "a-sufficiently-long-secret",
  JWT_REFRESH_SECRET: "another-sufficiently-long-secret",
};

describe("validateEnv", () => {
  it("accepts a valid development config", () => {
    const env = validateEnv({ ...base });
    expect(env.PAYMENTS_PROVIDER).toBe("none");
    expect(env.API_PORT).toBe(4000);
  });

  it("rejects a missing database url", () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: undefined })).toThrow();
  });

  it("requires stripe keys when provider is stripe", () => {
    expect(() => validateEnv({ ...base, PAYMENTS_PROVIDER: "stripe" })).toThrow();
  });

  const prodBase = {
    ...base,
    NODE_ENV: "production",
    JWT_ACCESS_SECRET: "Zq3v8Kp1Lr6Ty2Wn9Bx4Hc7Md5Fg0Js3Q",
    JWT_REFRESH_SECRET: "Yt5Ue8Ri2Op7As4Df1Gh6Jk9Lz3Xc0Vb5N",
  };

  it("accepts strong, distinct secrets in production", () => {
    expect(() => validateEnv({ ...prodBase })).not.toThrow();
  });

  it("rejects short or identical secrets in production", () => {
    expect(() => validateEnv({ ...prodBase, JWT_ACCESS_SECRET: "a-sufficiently-long-secret" })).toThrow();
    expect(() => validateEnv({ ...prodBase, JWT_REFRESH_SECRET: prodBase.JWT_ACCESS_SECRET })).toThrow();
  });

  it("refuses the sandbox provider in production unless explicitly allowed", () => {
    expect(() => validateEnv({ ...prodBase, PAYMENTS_PROVIDER: "sandbox" })).toThrow(/sandbox/);
    expect(() =>
      validateEnv({ ...prodBase, PAYMENTS_PROVIDER: "sandbox", ALLOW_SANDBOX_IN_PRODUCTION: "true" }),
    ).not.toThrow();
  });

  it("allows the sandbox provider in development", () => {
    expect(validateEnv({ ...base, PAYMENTS_PROVIDER: "sandbox" }).PAYMENTS_PROVIDER).toBe("sandbox");
  });

  it("validates TRUST_PROXY and cookie settings", () => {
    expect(validateEnv({ ...base, TRUST_PROXY: "1" }).TRUST_PROXY).toBe("1");
    expect(() => validateEnv({ ...base, TRUST_PROXY: "yes" })).toThrow();
    expect(() => validateEnv({ ...base, COOKIE_SAMESITE: "none", COOKIE_SECURE: "false" })).toThrow();
  });

  it("rejects default secrets in production", () => {
    expect(() =>
      validateEnv({
        ...base,
        NODE_ENV: "production",
        JWT_ACCESS_SECRET: "change-me-access",
      }),
    ).toThrow();
  });
});
