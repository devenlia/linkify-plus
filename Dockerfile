# Node 24 is required: SQLite ships with the runtime (node:sqlite), which is
# why this image needs no compiler and no native modules.
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
# Source maps are debug-only, and the bundled icon sets alone produce a
# 5.5 MB map of a raw string constant. Dropping them halves the image.
RUN find build -name '*.map' -delete

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    LINKIFY_DB=/data/linkify.db \
    BODY_SIZE_LIMIT=32M

# adapter-node bundles everything, so there are no runtime dependencies to copy.
COPY --from=build /app/build ./build
COPY --from=build /app/package.json ./

RUN mkdir -p /data && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "build"]
