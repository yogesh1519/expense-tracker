FROM node:20-alpine
ARG REPO_URL=""
LABEL org.opencontainers.image.source=$REPO_URL
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY migrations ./migrations
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
