# Built from the repository root (see deploy/compose.yaml): the lockfile and packages/contracts are there.
FROM node:26-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages packages
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
# Dev dependencies stay: the Prisma CLI applies migrations at start.
RUN npm ci -w api -w @feria/contracts
COPY apps/api apps/api
WORKDIR /app/apps/api
# Uploaded images go to var/, or to the volume deploy/compose.yaml mounts at /data: Docker gives a new
# volume the owner this folder has here, and the API does not run as root.
RUN npm run build && mkdir -p var /data && chown node:node var /data
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/main"]
