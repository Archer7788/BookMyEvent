FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server/src/ server/src/
COPY shared/ shared/
EXPOSE 3000
CMD ["node", "--experimental-strip-types", "server/src/index.ts"]
