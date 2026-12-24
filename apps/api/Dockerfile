# API image. Build it from the repository root: docker build -f apps/api/Dockerfile .
FROM node:24-slim AS build
RUN npm install -g pnpm@11.10.0
WORKDIR /repo
COPY . .
# postinstall generates the Prisma client; no database is needed for it.
RUN pnpm install --frozen-lockfile --filter @lebre/api
RUN pnpm --filter @lebre/api build
# The package with its production dependencies only, without workspace links.
RUN pnpm --filter @lebre/api deploy --prod --legacy --ignore-scripts /out

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 3000
# node directly, not through pnpm, so it receives the stop signal and closes the connections.
CMD ["node", "dist/main.js"]
