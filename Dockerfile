# syntax=docker/dockerfile:1

# ---- Build the web UI ----
FROM node:20-slim AS web-build
WORKDIR /app/web
COPY web/package.json ./
RUN npm install
COPY web/ ./
RUN npm run build

# ---- Build the server ----
FROM node:20-slim AS server-build
WORKDIR /app/server
COPY server/package.json ./
RUN npm install
COPY server/ ./
RUN npm run build

# ---- Runtime image ----
FROM node:20-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app/server

# Only production dependencies in the final image.
COPY server/package.json ./
RUN npm install --omit=dev && npm cache clean --force

# Compiled server + built web assets.
COPY --from=server-build /app/server/dist ./dist
COPY --from=web-build /app/web/dist /app/web/dist

ENV PORT=8080
ENV SATURN_DATA_DIR=/data
ENV SATURN_WEB_DIR=/app/web/dist

EXPOSE 8080
VOLUME ["/data"]

CMD ["node", "dist/index.js"]
