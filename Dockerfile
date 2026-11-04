# PremixTrack bản 3: một image chạy cả API NestJS lẫn giao diện React (docs/operations/deploy.md mục 5.1).
# Build: docker build -t premixtrack-v3-app:latest .   (chạy ở gốc repo; compose dùng chung Dockerfile này)
# Không có bí mật nào trong file này: mọi cấu hình đi vào lúc chạy qua .env (env_file trong docker-compose.yml).

# ---- Tầng 1: build server (nest build -> server/dist), cần devDependencies ----
FROM node:24-alpine AS server-build
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/nest-cli.json server/tsconfig.json server/tsconfig.build.json ./
COPY server/src ./src
RUN npm run build

# ---- Tầng 2: chỉ dependencies production của server (tầng riêng để image chạy không mang theo công cụ build) ----
FROM node:24-alpine AS server-deps
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Tầng 3: build giao diện (tsc -b && vite build -> client/dist) ----
FROM node:24-alpine AS client-build
WORKDIR /build/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- Tầng 4: image chạy ----
FROM node:24-alpine AS runtime
# User không root uid 1001 (khớp chown của thư mục file nạp trên máy chủ: deploy.md mục 7).
RUN addgroup -g 1001 -S app && adduser -S -u 1001 -G app -h /app app
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST_DIR=/app/web
COPY --from=server-deps --chown=app:app /build/server/node_modules ./node_modules
COPY --from=server-build --chown=app:app /build/server/dist ./dist
COPY --chown=app:app server/package.json ./package.json
COPY --from=client-build --chown=app:app /build/client/dist ./web
# Thư mục file nạp (IMPORT_RAW_DIR=/app/storage_data/imports): trên máy chủ được mount đè từ /opt/DataImport_premixtrack_v3.
RUN mkdir -p /app/storage_data && chown app:app /app/storage_data
USER app
EXPOSE 3000
# /api/v1/health luôn trả 200 khi tiến trình sống (kể cả CSDL DOWN/NOT_RUN), nên đây là kiểm "ứng dụng còn chạy"; tình trạng CSDL xem trong nội dung phản hồi.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main.js"]
