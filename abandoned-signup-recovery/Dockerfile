# Multi-stage build. The same image runs either the API or the worker; the
# process is selected by the container command (see docker-compose.yml).

# ---- deps: install production dependencies + generate Prisma client ----------
FROM node:20-slim AS deps
WORKDIR /app
# OpenSSL is required by Prisma's query engine on slim images.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev
# Generate the Prisma client against the schema.
COPY prisma ./prisma
RUN npx prisma generate

# ---- runtime ----------------------------------------------------------------
FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Copy installed deps (including generated Prisma client) and source.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma
COPY package.json ./
COPY src ./src

# Run as the built-in non-root user.
USER node

EXPOSE 3000

# Default to the API; docker-compose overrides this for the worker.
CMD ["node", "src/server.js"]
