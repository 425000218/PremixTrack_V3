# Prompt giao Antigravity: triển khai PremixTrack bản 3 (Docker + CI/CD)

Dán nguyên khối dưới đây vào Antigravity (mở thư mục `C:\PremixTrack_V3`). Soạn 02/11/2026. Chủ dự án đã chốt D1 = A (server phục vụ giao diện), D2 = dùng `PremixTrack_V3` hiện có, D3 = deploy chạy tay (02/11/2026, `docs/operations/deploy.md` mục 3).

---

Bạn là Full-stack Senior Developer/DevOps cho dự án **PremixTrack V3** (đồ án tốt nghiệp: NestJS 12 ESM + TypeORM gọi stored procedure + SQL Server 2019 mức tương thích 150 + React 19 + Vite + Tailwind 4, Clean Architecture 3 lớp). Trả lời và viết tài liệu bằng **tiếng Việt**. Nhiệm vụ: làm các artifact triển khai lên Proxmox (LXC 101 chạy ứng dụng, LXC 102 chạy SQL Server) theo kế hoạch đã duyệt, **mỗi việc một nhánh một PR**.

## 0. Đọc trước khi làm (bắt buộc)
1. `CLAUDE.md`, `AGENTS.md`, `.agent/rules.md` (MUST/SHOULD, đặc biệt mục Git, Bảo mật, Stack và thư viện), `.skill/skill.md`, `.skill/Architechture.md`.
2. **`docs/operations/deploy.md`** (kế hoạch triển khai: nguồn chân lý của việc này), `docs/operations/local-development.md`, `server/.env.example`, `server/src/app.setup.ts`, `server/src/main.ts`, `server/src/config/configuration.ts`, `.github/workflows/ci.yml`.
3. Tham khảo CHỈ ĐỌC (KHÔNG sửa, KHÔNG chép nguyên: khác kiến trúc): bản FE `PremixTrack-FE` (thư mục riêng ở máy chủ dự án): `.github/workflows/deploy.yml`, `Dockerfile`, `docker-compose.yml`, `DEPLOYMENT.md`, `deploy_lxc101.sh`. Bản FE **vẫn đang chạy** trên LXC 101 cổng 3000, thư mục `/opt/premixtrack`, container `premixtrack-app`: bản 3 không được đụng, không dùng lại tên, cổng, thư mục, volume của FE.

## 1. Việc cần làm (làm TUẦN TỰ; xong mỗi việc dừng, báo kết quả, chờ chủ dự án duyệt rồi mới làm việc kế)
**Việc 1: nhánh `feat/b23-phuc-vu-giao-dien`** (chỉ làm nếu D1 = A, mặc định). Server NestJS chưa phục vụ giao diện. Thêm vào `server/src/` (không thêm thư viện: dùng `NestExpressApplication.useStaticAssets` của `@nestjs/platform-express` đã có sẵn; kiểu `app` hiện là `INestApplication`, xử lý kiểu cho gọn) việc phục vụ thư mục trong biến môi trường `WEB_DIST_DIR`:
- Chỉ bật khi `WEB_DIST_DIR` có giá trị và thư mục tồn tại; không có thì hành vi hiện tại **không đổi** (dev và test không bị ảnh hưởng). Đọc biến qua `configuration.ts` như các biến khác, thêm vào `server/.env.example`.
- `GET` không bắt đầu bằng `/api` và không phải file thật thì trả `index.html` (SPA fallback cho `/position`, `/users`…); `/api/v1/*` và `/api/docs` giữ nguyên, `/api/v1/khong-co` vẫn 404 JSON theo gói phản hồi `{ success:false, error }`. Không đổi thứ tự `helmet()`, filter, interceptor. File băm tên trong `assets/` cho cache dài; `index.html` không cache.
- Test e2e (ở `server/tests/e2e/`, mẫu: các file e2e có sẵn): `/` trả HTML có `<div id="root"`; `/position` trả `index.html`; `/api/v1/health` vẫn JSON; `/api/v1/khong-co` vẫn 404 JSON; không đặt `WEB_DIST_DIR` thì `/` trả 404 JSON như hiện nay. Chạy `cd server && npm run build && npm test` (toàn bộ xanh), `npm run lint` (không cảnh báo mới), `cd client && npx tsc -b && npx vite build`.
- Không dùng `localStorage`/`sessionStorage` mới; không đụng `domain/`.

**Việc 2: nhánh `chore/deploy-docker`**: `Dockerfile`, `docker-compose.yml`, `.dockerignore` ở gốc repo theo `docs/operations/deploy.md` mục 5.1: nhiều tầng `node:24-alpine`; build `server/` (nest build) và `client/` (vite build), `npm ci --omit=dev` cho server; tầng chạy user không root uid 1001, chép `server/dist`, `node_modules` production, `client/dist` vào `/app/web`, `ENV NODE_ENV=production PORT=3000 WEB_DIST_DIR=/app/web`, `HEALTHCHECK` gọi `GET /api/v1/health`, `CMD ["node","dist/main.js"]`. Compose: project `premixtrack-v3`, dịch vụ/container `premixtrack-v3-app`, `ports: "3003:3000"`, `env_file: .env`, volume `/opt/DataImport_premixtrack_v3:/app/storage_data`, `restart: unless-stopped`, giới hạn bộ nhớ 1024M (ghi chú đo lại), log json-file `10m` × 3; biến bắt buộc dùng `${BIEN:?thông báo}`: `JWT_SECRET`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. Tên biến theo `server/.env.example` (KHÔNG dùng `DB_SERVER`, `API_PORT`, `STORAGE_RAW_DIR` của FE). Kiểm bằng `docker build` cục bộ nếu máy có Docker, hoặc ghi `NOT_RUN` kèm lý do; nếu build được, chạy thử container với `.env` giả chỉ có giá trị giả, `GET /api/v1/health` phải trả JSON với `database.status = NOT_RUN` (không có DB) và `/` trả giao diện; xóa container và image thử sau đó.

**Việc 3: nhánh `chore/deploy-ci`**: `.github/workflows/deploy.yml` theo mục 5.2 của kế hoạch: `workflow_dispatch` (có tham số `ref`), `runs-on: [self-hosted, premixtrack-v3]`; `rsync -a --delete --exclude='.env' --exclude='.git'` sang `/opt/premixtrack_v3`; chỉ ghi `.env` từ secret `ENV_FILE_V3` khi có giá trị (quyền 600); KHÔNG `chmod 777`; gắn thẻ image cũ `:prev` trước khi build; `docker compose -p premixtrack-v3 up -d --build`; chờ rồi `curl -f http://localhost:3003/api/v1/health` và kiểm trang chủ có `<div id="root"`; chỉ in "có/thiếu" cho từng biến bắt buộc, KHÔNG in giá trị, KHÔNG `set -x`; khi lỗi in 100 dòng log cuối rồi thoát khác 0. KHÔNG `docker compose down` toàn cục, không đụng container `premixtrack-app` của FE. Không đổi `ci.yml`. Kiểm cú pháp YAML (ví dụ `actionlint` nếu có, hoặc đọc kỹ); workflow này KHÔNG chạy được ở máy bạn, ghi `NOT_RUN`.

**Việc 4: cập nhật tài liệu** (gộp vào PR của việc 3): sửa `docs/operations/deploy.md` cho khớp thực tế bạn đã làm (tên file, biến), thêm vào `docs/operations/local-development.md` một mục ngắn trỏ sang deploy. KHÔNG sửa `docs/tien-do.md` (chủ dự án ghi).

## 2. Quy tắc cứng (vi phạm là dừng)
- **Git:** mỗi việc một nhánh cắt từ `dev` mới nhất; commit rồi mở PR vào `dev` bằng `gh pr create --base dev`; mô tả PR theo mẫu: thay đổi và TẠI SAO, lệnh đã chạy, `NOT_RUN` kèm lý do, G1–G10 nếu áp dụng. **Không push thẳng `dev`, không force-push, không bật auto-merge, không approve, không tự merge**: chủ dự án quyết định merge khi CI xanh. Không `git add -N .`. Cuối commit/PR thêm đúng dòng attribution mà công cụ của bạn quy định, nếu có.
- **Bí mật:** KHÔNG ghi mật khẩu, JWT secret, chuỗi kết nối, IP nội bộ, tên tài khoản CSDL vào source, docs, workflow, log, test, PR, chat. Chỉ dùng placeholder (`<địa chỉ máy chủ CSDL>`). Không commit `.env`. CI có test quét bí mật `server/tests/unit/noSecretsInRepo.test.ts`: phải xanh.
- **SQL Server:** KHÔNG chạy lệnh ghi lên SQL Server (tạo DB, login, schema, seed, SP, migration, BACKUP). KHÔNG đụng `PremixTrackDB` và `PremixTrack_DB`. DB của bản 3 là `PremixTrack_V3`. Lệnh cần chạy thì soạn sẵn cho chủ dự án (trong `docs/operations/deploy.md`).
- **Thư viện:** KHÔNG thêm thư viện npm mới; chỉ dùng danh sách `docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md`. Hạ tầng mới (nginx, v.v.) cần hỏi chủ dự án trước.
- **Phạm vi:** không làm gì ngoài đặc tả mục 2.3 (không JRP, không gom chuyến…), không đổi nghiệp vụ, `domain/`, schema, SP, API, quyền, giao diện. Không sửa file ngoài danh sách ở trên; cần sửa thì dừng, nêu lý do, hỏi.
- **Kiến trúc server:** giữ 3 lớp Controller → Service ← Repository; `domain/` thuần (test `server/tests/unit/architecture.test.ts` phải xanh).
- **Không đoán:** số lớp `TRUST_PROXY`, bộ nhớ container, cấu hình Cloudflare, tên thư mục thật ở LXC: ghi rõ là cần kiểm/đo thật, không bịa.
- **Bài học kỹ thuật:** nhiều file là CRLF: sửa bằng công cụ chỉnh sửa từng đoạn, không dùng script thay chuỗi nhiều dòng. Lệnh shell có dấu backtick trong chuỗi nháy kép sẽ bị thực thi: dùng heredoc nháy đơn. `vite build`, `tsc -b` chạy lâu: chạy có timeout, không báo xong khi chưa thấy kết quả. Sau khi sửa, **kiểm file thật sự đã đổi** (đọc lại/`git diff`), không chỉ tin lệnh đã chạy. Báo `NOT_RUN` thay vì PASS giả.

## 3. Mỗi việc xong, báo lại đúng mẫu
1. Việc đã làm (file đổi, TẠI SAO mỗi thay đổi không hiển nhiên). 2. Lệnh đã chạy và kết quả thật (số ca test, trạng thái build). 3. `NOT_RUN` kèm lý do. 4. Điểm còn mơ hồ cần chủ dự án quyết (đánh số). 5. Link PR. Rồi **dừng chờ duyệt**, không tự sang việc kế.

## 4. Phần chủ dự án làm tay (bạn KHÔNG làm, chỉ soạn lệnh chính xác trong `docs/operations/deploy.md` mục 7)
Đăng ký runner tự host trên LXC 101, tạo thư mục, tạo `.env`/secret `ENV_FILE_V3`, cấu hình Cloudflare Tunnel ở LXC 100, lệnh SQL (kèm BACKUP vào `/var/opt/mssql/backups/`), tạo ADMIN thật bằng `docker exec -it premixtrack-v3-app node dist/cli/create-admin.js`, đổi hoặc khóa tài khoản demo.

Bắt đầu bằng việc đọc mục 0, rồi tóm tắt cho tôi trong 10 dòng cách bạn hiểu nhiệm vụ và các điểm bạn thấy rủi ro; **chưa viết mã** cho tới khi tôi trả lời.
