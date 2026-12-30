FROM node:22-alpine AS builder
WORKDIR /app
COPY services/api-gateway/package*.json ./
RUN npm install
COPY services/api-gateway/tsconfig.json ./
COPY services/api-gateway/src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY services/api-gateway/package*.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY services/api-gateway/migrations ./migrations

ENV API_PORT=3001
EXPOSE 3001

CMD ["node", "dist/main.js"]
