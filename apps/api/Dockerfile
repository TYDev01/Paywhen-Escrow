# Escrow API. Build from the repository root:
#   docker build -f apps/api/Dockerfile .
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter "@escrow/api..."

COPY packages/core packages/core
COPY apps/api apps/api
RUN pnpm --filter @escrow/core build \
  && pnpm --filter @escrow/api exec prisma generate \
  && pnpm --filter @escrow/api build

ENV NODE_ENV=production
WORKDIR /app/apps/api
# Apply the schema (refuses destructive changes), then start.
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/main.js"]
