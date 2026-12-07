# Session server for the lockstep clock (server/README.md). Used by fly.toml and render.yaml.
# Build: the facilitator console and projector page (Vite). Runtime: Node runs server/*.ts by
# type stripping, with the engine and src/net/ modules imported as source; only `ws` is installed.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.facilitator.config.js VERSION ./
COPY src ./src
RUN npm run build:facilitator

FROM node:24-slim
ENV NODE_ENV=production \
    PORT=8080 \
    STATE_FILE=/data/session.json \
    CONSOLE_FILE=/app/dist/facilitator/facilitator.html \
    PROJECTOR_FILE=/app/dist/projector/projector.html
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY VERSION ./
COPY src ./src
COPY server ./server
COPY --from=build /app/dist/facilitator ./dist/facilitator
COPY --from=build /app/dist/projector ./dist/projector
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/index.ts"]
