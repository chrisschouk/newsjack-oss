# NewsJack web app for self-hosting. Built by self-host/docker-compose.yml with
# the repository root as context.
#
# NEXT_PUBLIC_ values are fixed into the bundle at build time, so the site
# address and the anon key are build arguments. Change either in .env and
# rebuild with `docker compose up -d --build`.

FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json tsconfig.json ./
COPY apps/web/package.json apps/web/
COPY apps/extension/package.json apps/extension/
COPY packages/ui/package.json packages/ui/
COPY packages/mcp/package.json packages/mcp/
COPY packages/sdk/package.json packages/sdk/
RUN pnpm install --frozen-lockfile

COPY apps/web apps/web
COPY packages packages
# Supabase Auth fetches its email templates over HTTP; the app serves them.
COPY supabase/templates apps/web/public/self-host/email

ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEWSJACK_SELF_HOST=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_DISABLE_GOOGLE_SIGNIN=1 \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN pnpm --filter @totalaudiopromo/ui build && pnpm --filter @newsjack/web build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
COPY --chown=node:node apps/web/vercel.json self-host/cron.mjs self-host/cron-schedule.mjs ./self-host/
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
