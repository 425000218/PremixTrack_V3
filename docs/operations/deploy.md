# Triển khai PremixTrack bản 3 lên Proxmox (LXC 101 + LXC 102)

Trạng thái: **kế hoạch** (02/11/2026); workflow `deploy.yml` đã viết (04/11/2026), chưa chạy lần nào. Nguồn tham khảo (chỉ đọc): `PremixTrack-FE/.github/workflows/deploy.yml`, `Dockerfile`, `docker-compose.yml`, `DEPLOYMENT.md`, `deploy_lxc101.sh`. Trả lời Q-058 ở mục 3. Không ghi IP nội bộ, tên tài khoản CSDL, mật khẩu, JWT secret vào file này hay vào repo.

Dự phòng khi NUC mất điện (dựng tạm trên VPS thuê theo giờ, tên miền `premixv3backup.dangbacnam.site`): `docs/operations/du-phong-vps.md`.

## 1. FE đang làm thế nào (đáp án để bám theo)
- GitHub Actions chạy trên **runner tự host** đặt ngay trên LXC 101. Khi push `main`, `dev`, `refactor` (hoặc chạy tay): checkout, `rsync` mã sang `/opt/premixtrack` (giữ `.env` của máy chủ; nếu secret `ENV_FILE` có giá trị thì ghi đè `.env`), `docker compose up -d --build`, rồi kiểm `GET /api/health` và trang chủ có `<div id="root"`.
- Một container `premixtrack-app` (Node 22 alpine, user không root uid 1001, giới hạn RAM 1,5 GB, log xoay vòng 10 MB × 3), cổng 3000, phục vụ cả giao diện (thư mục `dist`) và API. File nạp lưu ở volume trên máy chủ (`/opt/DataImport_premixtrack`).
- Ra Internet qua **Cloudflare Tunnel** ở LXC 100 (HTTPS ở biên, không mở cổng router). SQL Server 2022 chạy trong container Docker ở **LXC 102**, cổng 1433.
- Cập nhật = một lần push; quay lui = chạy lại workflow ở một commit cũ.

## 2. Bản 3 khác FE ở đâu (phải xử lý trước khi chép nguyên cách làm)
| Điểm | FE | Bản 3 | Hệ quả |
|---|---|---|---|
| Phục vụ giao diện | Express phục vụ `dist` | **Server NestJS chưa phục vụ file tĩnh**; `client/` là Vite build riêng (`client/dist`) | Cần một cách phục vụ giao diện (mục 3, quyết định D1) |
| Biến cấu hình | `DB_SERVER`, `API_PORT`, `WEB_DIST_DIR`, `STORAGE_RAW_DIR` | `PORT`, `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ENCRYPT`, `DB_TRUST_SERVER_CERTIFICATE`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `TRUST_PROXY`, `APP_TIMEZONE`, `IMPORT_RAW_DIR`, `SNAPSHOT_EXPORT_DIR` (ảnh Chụp lịch, trống = tắt) (xem `server/.env.example`) | Đặt tên biến theo bản 3, không chép biến FE |
| Cơ sở dữ liệu | `PremixTrackDB` | `PremixTrack_V3`; server **từ chối** chạy với `PremixTrackDB` và `PremixTrack_DB` | Không dùng lại `.env` của FE |
| Đăng nhập | Token trong phản hồi | Access token 15 phút trong bộ nhớ + **cookie refresh `pt_refresh` HttpOnly, `SameSite=Strict`, `Path=/api/v1/auth`, `Secure` mặc định bật khi `NODE_ENV=production`** | Giao diện và API **phải cùng origin** và đi qua HTTPS, nếu không cookie không gửi |
| Địa chỉ IP người dùng | không dùng | giới hạn đăng nhập 5 lần/15 phút theo IP, nhật ký có IP | `TRUST_PROXY` phải đúng số lớp proxy (mục 6) |
| Xuất ảnh "Chụp lịch" | có volume `DataExport` | không có | Không cần thư mục export |
| Lệnh quản trị | `dist/cli/*.cjs` | `node dist/cli/create-admin.js` | Mục 7, bước 7 |
| Kiểm trước khi deploy | không chạy test | CI chạy build, test, lint, quét bí mật | Deploy chỉ sau khi CI xanh |
| Cổng 3000 trên LXC 101 | FE đang dùng | — | Bản 3 **không được** chiếm cổng 3000 và thư mục `/opt/premixtrack` (FE vẫn đang chạy) |

## 3. Quyết định cần chủ dự án chốt (trả lời Q-058)
**02/11/2026: chủ dự án chốt D1, D2, D3 theo đề xuất** (cột "Đề xuất" bên dưới là quyết định cho D1–D3). Bảy mục Q-058 giữ ở dạng đề xuất; tên thư mục, cổng và container đã được chốt ở khối bên dưới (04/11/2026). Mục nào đổi thì báo để cập nhật tài liệu này.

**Quyết định đã chốt 04/11/2026 (chủ dự án xác nhận; ghi đè chỗ nào khác trong tài liệu này và trong `docs/plans/PROMPT-ANTIGRAVITY-DEPLOY.md`):**
- Cổng host của bản 3: **3003** (`ports: "3003:3000"`, trong container vẫn 3000). Cổng 3000 là của FE. Cloudflare ingress trỏ `http://<IP LXC 101>:3003`.
- Thư mục chạy trên LXC 101: **`/opt/premixtrack_v3`** (toàn chữ thường). Tên `/opt/Premixtrac_V3` trong Q-058 cũ là sai chính tả, đã bỏ.
- Thư mục file nạp: **`/opt/DataImport_premixtrack_v3`**, mount vào `/app/storage_data`, `IMPORT_RAW_DIR=/app/storage_data/imports`, chủ sở hữu `1001:1001` (uid của user trong container).
- **Không có thư mục export:** file Excel đề nghị mua được app tạo trong bộ nhớ rồi trả thẳng về trình duyệt, không lưu trên server, nên không có volume hay biến export.
- Tên: container `premixtrack-v3-app`, project compose `premixtrack-v3`, image `premixtrack-v3-app:latest`.

| # | Câu hỏi Q-058 | Đề xuất (từ cách FE đang chạy) |
|---|---|---|
| 1 | Thư mục file nạp | `/opt/DataImport_premixtrack_v3` trên LXC 101, mount vào container `/app/storage_data`, đặt `IMPORT_RAW_DIR=/app/storage_data/imports`. Không dùng chung với FE |
| 2 | Hoa/thường tên thư mục | Linux phân biệt hoa thường. **Đã chốt (04/11/2026) toàn chữ thường**: `/opt/premixtrack_v3` (tên `/opt/Premixtrac_V3` trong Q-058 cũ là sai chính tả, đã bỏ) |
| 3 | HĐH, Node | LXC Debian/Ubuntu (FE cài bằng `apt`). Node chạy **trong container** `node:24-alpine` (khớp CI Node 24), không cần cài Node lên LXC |
| 4 | Reverse proxy, HTTPS | Cloudflare Tunnel ở LXC 100 trỏ tên miền phụ riêng (ví dụ `premix-v3.<miền>`) tới `http://<IP LXC 101>:3003`. HTTPS kết thúc ở Cloudflare; không thêm nginx |
| 5 | Vị trí DB, chuỗi kết nối | SQL Server ở LXC 102 (cùng instance với FE), CSDL **`PremixTrack_V3`**, login ứng dụng riêng chỉ có `EXECUTE` trên `dbo` (đã có script `database/` của bản 3). Chuỗi kết nối nằm trong GitHub Secret `ENV_FILE_V3` và `.env` trên LXC 101 (quyền 600), không vào repo |
| 6 | Cách chạy tiến trình | Docker Compose, `restart: unless-stopped` (như FE); không systemd/pm2 |
| 7 | Cách cập nhật | GitHub Actions + runner tự host đặt trên LXC 101 (như FE), `docker compose up -d --build`, kiểm health |
| D1 | **Ai phục vụ giao diện** | **Đề xuất A:** server NestJS phục vụ `client/dist` bằng `useStaticAssets` của `@nestjs/platform-express` (đã có sẵn, không thêm thư viện) kèm trả `index.html` cho đường dẫn không bắt đầu bằng `/api`. Một container, một cổng, giống FE. Cần một task code nhỏ trước 09/11 (mục 5). **Phương án B:** thêm container nginx phục vụ tĩnh và proxy `/api` (không đổi code, nhưng thêm thành phần hạ tầng mới ngoài danh sách đang dùng, cần hỏi giảng viên) |
| D2 | CSDL dùng khi deploy | Dùng chính `PremixTrack_V3` đang có (dữ liệu demo) cho đợt nghiệm thu; sao lưu `BACKUP` vào `/var/opt/mssql/backups/` trước mỗi lần chạy migration (đường dẫn trong container Linux; ghi `D:\…` báo thành công nhưng không có file, xác nhận bằng `xp_dirtree`) |
| D3 | Khi nào deploy | Đề xuất: **chạy tay** (`workflow_dispatch`) ở đợt đầu; sau khi ổn mới bật tự chạy khi CI xanh trên `dev`. Lý do: sau 20/11 đóng băng code, tránh deploy ngoài ý muốn |

## 4. Kiến trúc đích
```
Internet ──HTTPS──> LXC 100 (Cloudflare Tunnel, cloudflared)
                        │  http, mạng nội bộ
                        ▼
                    LXC 101 :3003  container premixtrack-v3-app (NestJS + giao diện tĩnh)
                        │  TCP 1433
                        ▼
                    LXC 102  SQL Server (container Docker), CSDL PremixTrack_V3
```
FE (cổng 3000, `/opt/premixtrack`, container `premixtrack-app`) vẫn chạy song song và không bị đụng. Bản 3 dùng: thư mục `/opt/premixtrack_v3`, container `premixtrack-v3-app`, tên project compose `premixtrack-v3`, cổng host 3003 (trong container vẫn là 3000), volume `/opt/DataImport_premixtrack_v3`, image `premixtrack-v3-app:latest`.

## 5. Việc cần làm (mỗi việc một nhánh, một PR; thứ tự)
1. **`feat/b23-phuc-vu-giao-dien`** (nếu chọn D1 = A): trong `server/src/app.setup.ts` hoặc `main.ts`, khi biến `WEB_DIST_DIR` có giá trị thì phục vụ thư mục đó và trả `index.html` cho mọi `GET` không bắt đầu bằng `/api`; không đụng thứ tự `helmet()`, không làm Swagger `/api/docs` và `/api/v1/*` lệch. Test e2e: `/` trả `<div id="root"`, `/api/v1/health` vẫn JSON, đường dẫn SPA như `/position` trả `index.html`, `/api/v1/khong-co` vẫn 404 JSON. Không có `WEB_DIST_DIR` thì hành vi hiện tại không đổi (không ảnh hưởng dev, test). **Đã làm (04/11/2026, US-ALL-08, chờ duyệt PR):** mã ở `server/src/web/serve-web.ts`, gọi cuối `configureApp` trong `app.setup.ts`; biến `WEB_DIST_DIR` đọc qua `configuration.ts` (`webDistDir`), mẫu ở `server/.env.example`. Hành vi thực tế, cần biết khi viết Dockerfile và cấu hình proxy: (a) chỉ bật khi thư mục tồn tại **và có `index.html`**, nếu `WEB_DIST_DIR` đã đặt mà sai: `NODE_ENV=production` thì server **từ chối khởi động** (lỗi nêu đường dẫn đã resolve, thoát khác 0, container sẽ restart-loop: xem `docker logs`), ngoài production (dev, test) chỉ cảnh báo trong log rồi chạy ở chế độ chỉ-API; không đặt biến thì không đổi (AC-ALL-08.9); (b) `GET`/`HEAD` đường dẫn **không bắt đầu bằng `/api` và không có đuôi file** thì trả `index.html`; đường dẫn có đuôi mà không có file (vd `/assets/cu.js`) trả 404, không trả HTML; (c) cache: `assets/*` (tên băm) 1 năm immutable, `index.html` và `theme-init.js` `no-cache`, `fonts/*` và `brand/*` 1 ngày; (d) ngoài `/api/v1` (vd `/`, `/api`) khi **không** phục vụ giao diện là 404 HTML mặc định của Express, không phải JSON: chỉ `/api/v1/*` mới có gói lỗi `{ success:false, error }`; (e) CSP mặc định của `helmet()` đủ cho giao diện (script, font, logo, `theme-init.js` đều cùng origin), **không phải chỉnh**; nhưng CSP có `upgrade-insecure-requests`, nên truy cập thẳng `http://<IP>:3003` bằng HTTP (không qua Cloudflare/HTTPS) có thể bị trình duyệt nâng cấp tài nguyên lên HTTPS và hỏng giao diện: đúng với quy ước mục 6 (người dùng thật chỉ vào qua tên miền HTTPS; ở `http://localhost` trình duyệt miễn nâng cấp). **Quy ước kiểm thử:** kiểm giao diện chỉ qua HTTPS (tên miền Cloudflare) hoặc `localhost`; kiểm trực tiếp trên LXC 101 bằng `curl` (ví dụ `curl -i http://localhost:3003/` và `/api/v1/health`), **không** mở `http://<IP>:3003` bằng trình duyệt.
2. **`chore/deploy-docker`**: `Dockerfile` (nhiều tầng, xem 5.1), `docker-compose.yml`, `.dockerignore`, `.env.example` bổ sung biến deploy (không bí mật).
3. **`chore/deploy-ci`**: `.github/workflows/deploy.yml` (xem 5.2). Không đổi `ci.yml`.
4. Chủ dự án làm tay ở máy chủ (mục 7): đăng ký runner, tạo thư mục, tạo `.env`, cấu hình Cloudflare, chạy lệnh SQL.

### 5.1 Dockerfile, compose
- **File thật (viết 04/11/2026, ở gốc repo):** `Dockerfile`, `docker-compose.yml`, `.dockerignore`, và `.gitattributes` (ép LF cho các file này để CRLF của Windows không làm hỏng chúng trong Alpine). Dockerfile có 4 tầng `node:24-alpine`: `server-build` (`npm ci`, `nest build`), `server-deps` (`npm ci --omit=dev`, tầng riêng để image chạy không mang devDependencies), `client-build` (`npm ci`, `tsc -b && vite build`), `runtime`. Không có `ARG`/`ENV` chứa bí mật; mọi cấu hình đi vào lúc chạy qua `.env`.
- **Kiểm Dockerfile bằng CI (máy dev không có Docker):** workflow `.github/workflows/docker-build-check.yml` chạy trên runner GitHub khi PR đổi `Dockerfile`, compose, `.dockerignore` hoặc `package*.json`: build image, chạy container với `.env` giả (không secret, không SQL Server), kiểm healthy, health `NOT_RUN`, `/`, `/position`, 404 JSON, uid 1001, từ chối khởi động khi `WEB_DIST_DIR` sai, `docker compose config` (3003:3000, thiếu biến bắt buộc thì dừng), rồi dọn. Không phải workflow deploy.
- Tầng chạy: user không root `app` uid 1001, chép `dist`, `node_modules` (production), `package.json` của server và `client/dist` vào `/app/web`; `ENV NODE_ENV=production PORT=3000 WEB_DIST_DIR=/app/web`; thư mục `/app/storage_data` thuộc uid 1001; `HEALTHCHECK` gọi `GET /api/v1/health` bằng `node` (có sẵn trong image, không cài thêm; endpoint luôn 200 khi tiến trình sống, kể cả CSDL DOWN hoặc NOT_RUN, nên healthy nghĩa là "ứng dụng chạy", còn tình trạng CSDL xem trong nội dung phản hồi); `CMD ["node","dist/main.js"]` (đường dẫn thật sau `nest build`, ESM). `.dockerignore` loại `.git`, `.env*` (trừ `.env.example`), `docs`, `database`, `server/tests`, `storage`, `*.xlsx` và dữ liệu thật; image không cần `docs/` và `database/` khi chạy.
- Compose: tên project `premixtrack-v3`, dịch vụ `premixtrack-v3-app`, `ports: "3003:3000"`, `env_file: .env`, volume `/opt/DataImport_premixtrack_v3:/app/storage_data`, `restart: unless-stopped`, giới hạn bộ nhớ 1024M (LXC 101 có 3 GiB RAM, khả dụng khoảng 2 GiB, và FE đang chạy: **đo bộ nhớ thật trước khi chốt**), log json-file 10m × 3. Biến bắt buộc dùng cú pháp `${BIEN:?thông báo}` để thiếu là dừng (như FE): `JWT_SECRET`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. Trong file thật: giới hạn bằng `mem_limit: 1024m`; các biến bắt buộc khai ở khóa `environment:` (để Compose kiểm lúc `up`), còn toàn bộ `.env` vẫn nạp qua `env_file`. Mật khẩu có ký tự `$` phải bọc nháy đơn trong `.env` (`DB_PASSWORD='...'`), nếu không Compose coi `$...` là tên biến. `.env.example` không cần thêm biến deploy: `WEB_DIST_DIR` đã có từ PR #65 và image đã đặt sẵn `WEB_DIST_DIR=/app/web`.
- Mặc định an toàn cho `.env` máy chủ: `NODE_ENV=production`, `COOKIE_SECURE=true` (hoặc bỏ dòng để lấy mặc định), `TRUST_PROXY=1`, `DB_ENCRYPT=false` và `DB_TRUST_SERVER_CERTIFICATE=true` như đang chạy ở máy dev (chủ dự án xác nhận theo cấu hình LXC 102), `IMPORT_RAW_DIR=/app/storage_data/imports`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`.

### 5.2 Workflow `deploy.yml`
- Kích hoạt: `workflow_dispatch` (D3). Runner `self-hosted` có nhãn riêng cho bản 3 (xem mục 7.1).
- Các bước, bám FE nhưng sửa chỗ yếu: (1) checkout `persist-credentials: false`; (2) `rsync -a --delete --exclude='.env' --exclude='.git'` sang `/opt/premixtrack_v3` (FE không có `--delete`, nên file đã xóa trong repo vẫn nằm lại); (3) chỉ ghi `.env` từ secret `ENV_FILE_V3` khi secret có giá trị, quyền `600`, **không** `chmod 777` thư mục, không `666` cho `.env` (FE làm vậy cho trình sửa file web, bản 3 không cần); (4) `docker compose -p premixtrack-v3 up -d --build`; (5) chờ rồi `curl -f http://localhost:3003/api/v1/health` (JSON có `database.status = UP` và `compatibilityOk`), `curl` trang chủ có `<div id="root"`; (6) in `docker logs --tail 30` nhưng không in giá trị biến; (7) khi lỗi, in 100 dòng log cuối rồi thoát mã khác 0.
- Không dùng `docker compose down` cho cả máy; không đụng container `premixtrack-app` của FE (kiểm bằng tên project).
- Quay lui: chạy lại workflow ở commit trước (chọn `ref` khi chạy tay); ảnh image cũ `premixtrack-v3-app:prev` được gắn thẻ trước khi build để quay lui nhanh bằng `docker compose` mà không cần build lại.
- **File thật (viết 04/11/2026):** `.github/workflows/deploy.yml`, tên hiển thị "PremixTrack V3 Deploy". Chỉ `workflow_dispatch`, input `ref` (mặc định `dev`), `permissions: contents: read`, `concurrency` một nhóm (`premixtrack-v3-deploy`, không hủy giữa chừng), `runs-on: [self-hosted, premixtrack-v3]`. Khác kế hoạch ở các điểm: `.env` mặc định dùng file đã có trong `/opt/premixtrack_v3` (secret `ENV_FILE_V3` chỉ ghi đè khi có giá trị); trước khi build, kiểm `JWT_SECRET`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `NODE_ENV` và chỉ in `present`/`missing`; chờ tối đa khoảng 90 giây (18 lần × 5 giây) cho `/api/v1/health`, in nguyên phản hồi health (để thấy `database.status`; nếu không phải `UP` thì in cảnh báo và 100 dòng log nhưng **không** làm đỏ job, vì container vẫn chạy và chủ dự án cần đọc nguyên nhân); cuối job luôn in `docker image ls` và `docker stats --no-stream` để đo RAM. `docker-build-check.yml` vẫn là job kiểm riêng trên GitHub, không liên quan deploy.

## 6. Chú ý riêng của bản 3
- **Cookie `Secure` và `TRUST_PROXY`:** trình duyệt nói chuyện HTTPS với Cloudflare, còn cloudflared nói HTTP với LXC 101. Cookie `Secure` vẫn đặt được vì trình duyệt thấy HTTPS. Số lớp proxy phía trước Node là **1** (cloudflared) nếu Cloudflare truyền IP thật trong `X-Forwarded-For`; **phải kiểm thật** bằng cách đăng nhập sai 6 lần từ hai máy khác nhau rồi xem nhật ký (`auth.login` có `Ip` đúng máy) và thấy máy kia chưa bị 429. Không đoán số này.
- **Cùng origin:** mọi truy cập qua một tên miền; không dùng `http://<IP>:3003` cho người dùng thật vì cookie `Secure` sẽ không gửi.
- **Swagger `/api/docs`** bắt buộc mật khẩu (Q-005, đổi 05/11/2026): trình duyệt hiện hộp hỏi Basic Auth, đăng nhập bằng tài khoản của ứng dụng có quyền `api-docs.view` (mặc định ADMIN). Cloudflare Access vẫn là lớp ngoài; cổng này là lớp trong, bật ở mọi môi trường. Sai quá 5 lần / 15 phút / IP thì 429 (khóa riêng, không ảnh hưởng đăng nhập giao diện); phải khai đúng `TRUST_PROXY` để IP là IP thật.
- **Tài khoản thử:** bản triển khai dùng DB đã có tài khoản demo mật khẩu yếu; **đổi mật khẩu hoặc khóa** các tài khoản demo trước khi mở ra ngoài, tạo ADMIN thật bằng CLI.
- **Dữ liệu thật:** không nạp file ERP thật vào DB khi chưa ẩn danh; sao lưu trước mọi lần nạp.

## 6a. Hiện trạng LXC 101 (quét chỉ đọc 04/11/2026, chủ dự án xác nhận; không ghi IP hay mật khẩu)
- **Cổng:** 3003 trống. 3001 đang do `uptime-kuma` dùng (lý do bỏ 3001). Cổng đã dùng: 3000 (FE), 3001, 7575, 8000, 8080, 8081, 8089, 8888, 9443.
- **Bộ nhớ, đĩa:** RAM thực tế **3 GiB** (không phải 2 GB), khả dụng khoảng 2 GiB; swap 512 MiB đang dùng khoảng 60%; đĩa gốc 35 GB còn khoảng 12 GB. Giới hạn container **1536m** từ 14/11/2026 (trước là 1024m; số đo và lý do ở `nhat-ky-trien-khai-lxc101.md` mục 22).
- **Docker Build Cache** đang khoảng 10 GB (khoảng 9 GB dọn được). Trước lần build V3 đầu tiên, chủ dự án duyệt và tự chạy (lệnh ghi): `docker builder prune -f --filter until=168h`.
- **Runner:** V3 cần runner **riêng** gắn repo `425000218/PremixTrack_V3`, thư mục `/opt/actions-runner-v3`, nhãn `premixtrack-v3`, tên dịch vụ do `svc.sh` tạo. Runner của FE (`/opt/actions-runner`, repo PremixTrack-tailwind) **không đụng**.
- **Thư mục:** `/opt/premixtrack_v3` và `/opt/DataImport_premixtrack_v3` **chưa tồn tại** (tạo ở mục 7). Không dùng quyền 777 như thư mục của FE: 755 cho thư mục mã; 750 hoặc 770 cho thư mục file nạp (chủ sở hữu `1001:1001`). FE có `/opt/DataExport_premixtrack`, V3 không dùng (không lưu file export).
- Lệnh đã chạy lúc quét đều chỉ đọc (liệt kê cổng, `free`, `df`, `docker system df`, liệt kê thư mục `/opt`).

## 7. Thiết lập lần đầu (chủ dự án chạy tay; mọi lệnh ghi lên SQL Server cần duyệt từng lệnh)
1. **Runner:** trên LXC 101, tạo thư mục riêng (ví dụ `/opt/actions-runner-v3`), tải runner theo hướng dẫn ở GitHub (Settings → Actions → Runners → New self-hosted runner của repo `425000218/PremixTrack_V3`), đăng ký với nhãn `premixtrack-v3`, cài thành dịch vụ (`./svc.sh install && ./svc.sh start`). Runner của FE gắn vào repo FE nên **không dùng chung** được. Người dùng chạy runner phải nằm trong nhóm `docker`.
2. **Thư mục:** `sudo mkdir -p /opt/premixtrack_v3 /opt/DataImport_premixtrack_v3 && sudo chown -R 1001:1001 /opt/DataImport_premixtrack_v3 && sudo chmod 750 /opt/DataImport_premixtrack_v3` (không 777; thư mục mã 755); runner có quyền ghi `/opt/premixtrack_v3`. Trước đó kiểm cổng 3003 còn trống: `ss -ltn | grep 3003` (không in dòng nào là trống). Kiểm bộ nhớ LXC 101 để chốt giới hạn container (FE đang chạy; số đo 04/11/2026 ở khối "Hiện trạng LXC 101" bên dưới): `free -m` và `docker stats --no-stream`; sau khi bản 3 chạy thật, đo lại rồi chỉnh `mem_limit` trong `docker-compose.yml` nếu cần.
3. **`.env`:** tạo `/opt/premixtrack_v3/.env` (quyền 600) theo mục 5.1; đặt `JWT_SECRET` ngẫu nhiên ≥ 32 ký tự (`node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`); hoặc dán vào GitHub Secret `ENV_FILE_V3`.
4. **CSDL (LXC 102, lệnh ghi cần duyệt):** nếu chưa có thì tạo `PremixTrack_V3`, login ứng dụng, chạy schema, seed, SP, migration theo `docs/operations/local-development.md` bằng `sqlcmd -f 65001`. Nếu DB đã có từ máy dev: chỉ chạy migration còn thiếu. **BACKUP trước**, ghi vào `/var/opt/mssql/backups/` và xác nhận có file bằng `xp_dirtree`. Không đụng `PremixTrackDB`, `PremixTrack_DB`.
5. **Cloudflare (LXC 100):** thêm ingress `premix-v3.<miền>` → `http://<IP LXC 101>:3003`, rồi `sudo systemctl restart cloudflared`. Kiểm tên miền có bản ghi DNS trỏ tunnel.
6. **Dọn Build Cache rồi chạy workflow** lần đầu (lệnh ghi, chủ dự án duyệt: `docker builder prune -f --filter until=168h` trước build V3 đầu tiên, mục 6a). Chạy workflow (Actions → PremixTrack V3 Deploy → Run workflow, nhánh `dev`).
7. **Tạo ADMIN thật:** `docker exec -it premixtrack-v3-app node dist/cli/create-admin.js` (hỏi mật khẩu không hiện chữ), rồi khóa hoặc đổi mật khẩu các tài khoản demo.

### 7.1 Thư mục và quyền thật (đã dựng 04/11/2026)
- Runner chạy bằng user **`runnerv3` (uid 1300, nhóm `docker`)**, thư mục runner `/opt/actions-runner-v3`, tên `lxc101-v3`, nhãn `premixtrack-v3`. Runner của FE chạy bằng root nên V3 dùng user riêng; uid 1300 cố định để không trùng 1001 (uid của user trong container).
- `/opt/premixtrack_v3`: thư mục chạy, chủ `runnerv3`, 755. `/opt/premixtrack_v3/.env`: chủ `runnerv3`, quyền 600. `rsync --delete` của workflow giữ `.env` nhưng xóa mọi file lạ khác trong thư mục, nên không để file riêng ở đó (bản sao lưu `.env` giữ ngoài thư mục này).
- `/opt/DataImport_premixtrack_v3`: chủ **`1001:1001`**, 750 (container ghi file nạp bằng uid 1001). `/opt/DataExport_premixtrack_v3` có tạo nhưng bản 3 không dùng.
- Hostname: `premixv3.dangbacnam.site` trỏ `http://<IP LXC 101>:3003` ở Cloudflare Tunnel (LXC 100). Trong thời gian nghiệm thu nên bật **Cloudflare Access** (đăng nhập bằng email) cho hostname này, vì dữ liệu demo còn tài khoản yếu (mục 6).

### 7.2 Chạy deploy tay trên GitHub
1. Vào repo `425000218/PremixTrack_V3` → **Actions** → **PremixTrack V3 Deploy** → **Run workflow**.
2. Chọn `ref` (mặc định `dev`; có thể là nhánh, tag hoặc mã commit) → **Run workflow**. Chỉ nên deploy commit mà CI đã xanh.
3. Đọc log bước "Chờ và kiểm health, giao diện": phản hồi health in nguyên văn; `database.status` phải là `UP` (không phải `UP` thì job in cảnh báo kèm 100 dòng log cuối). Bước cuối in `docker image ls` và `docker stats --no-stream` (RAM thật của container).
4. Chưa có secret `ENV_FILE_V3` thì workflow dùng `.env` đã có trên máy chủ (cách đang dùng).

### 7.3 Quay lui (rollback)
- **Cách 1 (nên dùng):** chạy lại workflow với `ref` là mã commit của lần deploy tốt trước đó; build lại từ mã cũ.
- **Cách 2 (nhanh, không build), thao tác tay trên LXC 101:** workflow gắn `premixtrack-v3-app:prev` cho image của lần deploy trước mỗi khi build. Chỉ giữ **một** bản `:prev` (lần deploy kế tiếp ghi đè). Chạy bằng user `runnerv3` hoặc người có quyền `docker`:
  ```bash
  docker tag premixtrack-v3-app:prev premixtrack-v3-app:latest
  cd /opt/premixtrack_v3 && docker compose -p premixtrack-v3 up -d --no-build
  ```
  Lưu ý: nếu schema CSDL đã thay đổi theo bản mới, quay lui image không quay lui DB; khôi phục DB từ bản sao lưu ở `/var/opt/mssql/backups/` (lệnh ghi, chủ dự án duyệt).
- Không dùng `docker compose down` không kèm `-p`; FE (`premixtrack-app`) chạy cùng máy.

## 8. Kiểm sau deploy (nghiệm thu)
Ghi PASS/FAIL/NOT_RUN từng mục vào `docs/tien-do.md`:
- `GET /api/v1/health` qua tên miền: `database.status = UP`, `compatibilityLevel = 150`.
- Trang chủ mở được; F5 ở `/position` không 404; đăng nhập, F5 giữ phiên (cookie `pt_refresh` có `Secure; HttpOnly; SameSite=Strict`); đăng xuất.
- Đổi VI/EN, sáng/tối giữ sau F5; số và ngày đúng.
- Giới hạn đăng nhập theo IP đúng (mục 6).
- Nạp thử một file ở môi trường thử (không phải dữ liệu thật): file gốc nằm trong `/opt/DataImport_premixtrack_v3`.
- Khởi động lại container và LXC 101: ứng dụng tự lên (`restart: unless-stopped`).
- FE (cổng 3000) vẫn chạy bình thường.

## 9. Rủi ro
| Rủi ro | Cách giảm |
|---|---|
| Hai ứng dụng trên LXC 101 (3 GiB RAM, swap đã dùng nhiều) tranh bộ nhớ | Giới hạn bộ nhớ từng container, đo `docker stats` khi chạy thật; nếu thiếu thì tăng RAM LXC |
| Runner của FE và bản 3 chung máy, lệnh `docker compose down` lan sang nhau | Luôn dùng `-p premixtrack-v3` và tên container riêng; không `down` toàn cục |
| Cookie `Secure` không đặt được vì truy cập qua HTTP/IP | Chỉ phát hành qua tên miền HTTPS; kiểm ở mục 8 |
| `TRUST_PROXY` sai: mọi người dùng chung một IP (bị 429 cả công ty) hoặc IP giả được | Kiểm thật ở mục 6 trước khi mở rộng |
| `.env` lộ trong log workflow | Chỉ in "có/thiếu" từng biến như FE; không `set -x`; không in secret |
| Quên sao lưu trước migration | Quy trình mục 7.4; chủ dự án duyệt từng lệnh ghi |
| Sau 20/11 cần sửa lỗi gấp | Deploy chạy tay, quay lui bằng commit cũ hoặc image `:prev` |
