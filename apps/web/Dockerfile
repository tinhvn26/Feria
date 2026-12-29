# Built from the repository root (see deploy/compose.yaml): the lockfile and packages/contracts are there.
FROM node:26-slim
WORKDIR /app
RUN mkdir -p apps/api apps/web packages && chown -R node:node .
USER node
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node packages packages
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
RUN npm ci -w web -w @feria/contracts
COPY --chown=node:node apps/web apps/web
WORKDIR /app/apps/web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
EXPOSE 3001
# Built at start, not in the image: the build prerenders pages from the running API (see docs/guide/deploy.md).
CMD ["sh", "-c", "npm run build && exec npx next start -p 3001"]
