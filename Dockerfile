# ─── Stage 1: Build Frontend ────────────────────────
FROM node:20-alpine AS frontend-builder

WORKDIR /app/client
COPY client/package*.json ./
RUN npm install --legacy-peer-deps
COPY client/ ./
RUN npx vite build

# ─── Stage 2: Build Backend ─────────────────────────
FROM node:20-alpine AS backend-builder

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# ─── Stage 3: Production ────────────────────────────
FROM node:20-alpine

WORKDIR /app

RUN mkdir -p /app/uploads && chown -R node:node /app

COPY --from=backend-builder /app/node_modules ./node_modules
COPY package*.json ./
COPY src/ ./src/
COPY migrations/ ./migrations/
COPY --from=frontend-builder /app/public ./public/

USER node

EXPOSE 3000

CMD ["node", "src/app.js"]
