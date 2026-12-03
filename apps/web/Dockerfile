# Escrow web app. Build from the repository root:
#   docker build -f apps/web/Dockerfile .
FROM node:22-bookworm-slim
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "@escrow/web..."

COPY packages/core packages/core
COPY apps/web apps/web

# The browser calls /api on this site; Next forwards it to the API service.
ARG NEXT_PUBLIC_API_BASE_URL=/api
ARG API_INTERNAL_URL
ARG CANONICAL_HOST
ARG REDIRECT_HOSTS
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    API_INTERNAL_URL=$API_INTERNAL_URL \
    CANONICAL_HOST=$CANONICAL_HOST \
    REDIRECT_HOSTS=$REDIRECT_HOSTS \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @escrow/core build && pnpm --filter @escrow/web build

ENV NODE_ENV=production
WORKDIR /app/apps/web
CMD ["sh", "-c", "exec node_modules/.bin/next start -p ${PORT:-3000}"]
