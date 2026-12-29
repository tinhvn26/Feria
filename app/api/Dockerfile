FROM node:26-slim
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Dev dependencies stay: the Prisma CLI applies migrations at start.
RUN npm ci
COPY . .
# Uploaded images go to var/, or to the volume deploy/compose.yaml mounts at /data: Docker gives a new
# volume the owner this folder has here, and the API does not run as root.
RUN npm run build && mkdir -p var /data && chown node:node var /data
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/main"]
