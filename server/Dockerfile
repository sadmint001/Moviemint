FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY server/package*.json ./server/
RUN npm ci --workspace=server --include-workspace-root
COPY server ./server
RUN npm run build --workspace=server

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV API_PORT=8787
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/config ./server/config
COPY --from=builder /app/server/data ./server/data
COPY --from=builder /app/server/package.json ./server/package.json
EXPOSE 8787
CMD ["node", "server/dist/index.js"]
