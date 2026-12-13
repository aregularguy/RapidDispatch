# syntax=docker/dockerfile:1

# ---- build: install everything, compile TypeScript ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ---- runtime: production dependencies + compiled JS only ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
USER node
EXPOSE 4000
# The same image runs three ways (see docker-compose.yml): the API (default), the queue
# consumer (`node dist/consumer.js`) and the one-shot migrate + seed step.
CMD ["node", "dist/server.js"]
