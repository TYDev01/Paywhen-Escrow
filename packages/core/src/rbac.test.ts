import { describe, it, expect } from "vitest";
import { hasPermission, permissionsFor } from "./rbac.js";

describe("rbac", () => {
  it("grants buyer the ability to create and fund", () => {
    expect(hasPermission(["BUYER"], "agreement:create")).toBe(true);
    expect(hasPermission(["BUYER"], "transaction:fund")).toBe(true);
  });

  it("denies buyers dispute resolution and money approval", () => {
    expect(hasPermission(["BUYER"], "dispute:resolve")).toBe(false);
    expect(hasPermission(["BUYER"], "payout:approve")).toBe(false);
  });

  it("unions permissions across multiple roles", () => {
    const perms = permissionsFor(["BUYER", "SELLER"]);
    expect(perms.has("delivery:submit")).toBe(true);
    expect(perms.has("delivery:inspect")).toBe(true);
  });

  it("restricts money approval to admins", () => {
    expect(hasPermission(["ADMIN"], "refund:approve")).toBe(true);
    expect(hasPermission(["DISPUTE_AGENT"], "refund:approve")).toBe(false);
  });
});

describe("staff permissions", () => {
  it("lets admins and dispute agents resolve disputes, not support", () => {
    expect(hasPermission(["ADMIN"], "dispute:resolve")).toBe(true);
    expect(hasPermission(["DISPUTE_AGENT"], "dispute:resolve")).toBe(true);
    expect(hasPermission(["SUPPORT"], "dispute:resolve")).toBe(false);
  });

  it("lets only admins confirm bank deposits and edit platform settings", () => {
    expect(hasPermission(["ADMIN"], "deposit:approve")).toBe(true);
    expect(hasPermission(["ADMIN"], "settings:manage")).toBe(true);
    for (const role of ["BUYER", "SELLER", "SUPPORT", "DISPUTE_AGENT", "COMPLIANCE"] as const) {
      expect(hasPermission([role], "deposit:approve")).toBe(false);
      expect(hasPermission([role], "settings:manage")).toBe(false);
    }
  });

  it("lets admins and support handle tickets, not buyers or sellers", () => {
    expect(hasPermission(["ADMIN"], "support:manage")).toBe(true);
    expect(hasPermission(["SUPPORT"], "support:manage")).toBe(true);
    expect(hasPermission(["BUYER", "SELLER"], "support:manage")).toBe(false);
  });
});
