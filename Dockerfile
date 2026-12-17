# Build stage
FROM node:20-alpine as build

WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# Production stage
FROM node:20-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=build /app/dist ./dist
COPY server.mjs ./server.mjs
COPY constants/geminiModels.js ./constants/geminiModels.js
COPY constants/aiModels.js constants/aiPricing.js ./constants/
COPY services/aiUsage.mjs services/openaiGateway.mjs ./services/
COPY services/geminiGateway.mjs ./services/geminiGateway.mjs
COPY services/dotBrief.mjs ./services/dotBrief.mjs
COPY services/legacyRedirect.mjs ./services/

USER node

EXPOSE 8080

CMD ["node", "server.mjs"]
