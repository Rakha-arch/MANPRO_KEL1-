# ---------- Tahap 1: build frontend ----------
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Tahap 2: runtime ----------
FROM node:20-alpine

ENV NODE_ENV=production
ENV PORT=5000

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Hasil build frontend + kode backend
COPY --from=build /app/dist ./dist
COPY server.js ./
COPY server ./server
COPY scripts ./scripts

EXPOSE 5000

# Jalankan sebagai user non-root
USER node

CMD ["node", "server.js"]
