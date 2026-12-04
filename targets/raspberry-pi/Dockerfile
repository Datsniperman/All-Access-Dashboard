FROM node:20-bookworm-slim
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/core-server ./apps/core-server
COPY apps/web ./apps/web
RUN npm install --workspaces --include-workspace-root=false || npm install
RUN npm run build
EXPOSE 4740
ENV PORT=4740
ENV HOST=0.0.0.0
ENV ALL_ACCESS_DB_PATH=/data/all-access.db
VOLUME ["/data"]
CMD ["node", "apps/core-server/dist/index.js"]
