#!/usr/bin/env node
/**
 * Grant (or revoke) the ADMIN role for a user, by email.
 *
 *   node scripts/grant-admin.cjs you@example.com          # grant ADMIN
 *   node scripts/grant-admin.cjs you@example.com --revoke  # remove ADMIN
 *
 * This is the bootstrap path for the first administrator, since the in-app
 * role manager itself requires an existing admin. Reads DATABASE_URL from
 * apps/api/.env (or the environment).
 */
const fs = require("fs");
const path = require("path");

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(__dirname, "..", ".env");
  try {
    for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
      const m = line.match(/^\s*DATABASE_URL\s*=\s*(.*)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* ignore */
  }
  return undefined;
}

async function main() {
  const email = process.argv[2];
  const revoke = process.argv.includes("--revoke");
  if (!email || email.startsWith("--")) {
    console.error("Usage: node scripts/grant-admin.cjs <email> [--revoke]");
    process.exit(1);
  }
  const url = loadDatabaseUrl();
  if (!url) {
    console.error("DATABASE_URL not found (set it in apps/api/.env or the environment).");
    process.exit(1);
  }

  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true, displayName: true },
    });
    if (!user) {
      console.error(`No user with email "${email}". Register in the app first, then re-run.`);
      process.exit(1);
    }
    const role = await prisma.role.upsert({
      where: { name: "ADMIN" },
      update: {},
      create: { name: "ADMIN", description: "Platform administrator" },
    });

    if (revoke) {
      await prisma.userRole.deleteMany({ where: { userId: user.id, roleId: role.id } });
      console.log(`Revoked ADMIN from ${user.displayName} <${email}>.`);
    } else {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });
      console.log(`Granted ADMIN to ${user.displayName} <${email}>. Sign out and back in, then visit /admin.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
