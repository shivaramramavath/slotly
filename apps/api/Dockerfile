FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.15.0 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api

RUN pnpm install --filter @slotly/api... --frozen-lockfile=false
RUN pnpm --filter @slotly/api... build

EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
