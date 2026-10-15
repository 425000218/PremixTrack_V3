# Tiến độ PremixTrack bản 3

Cập nhật: 16/10/2026 · Nhánh `dev`, đã push lên `origin` (GitHub `425000218/PremixTrack_V3`) · Hạn: đóng băng code 09/11/2026, nộp khoảng 25/11/2026.

## 1. Đang ở đâu

**Bước 0 (khung dự án): xong phần code, chờ chủ dự án review và tạo CSDL.** Bước kế tiếp: bước 1 F01a (đăng nhập, xem mình, đổi mật khẩu), làm ở phiên mới.

| Bước | Nội dung | Trạng thái |
|---|---|---|
| 0 | Khung NestJS + client, baseline CSDL, seed, test DB trong transaction, chép domain + test domain | `READY_FOR_REVIEW` (phần chạy trên DB: `NOT_RUN`) |
| 1 → 15 | Theo `docs/chuyen-giao/KE-HOACH-XAY-DUNG-LAI.md` mục 4 | Chưa làm |

## 2. Quyết định trong bước 0 (15/10/2026)

| # | Quyết định | Ai chốt |
|---|---|---|
| C4 | Tiền tố SP là `usp_<Module>_<HànhĐộng>`. Bản sao đặc tả 1.2 trong repo đã đổi mọi `sp_` → `usp_` (dòng 4 của đặc tả ghi lý do) | Chủ dự án |
| C5 | Chép phần khung từ `Premix_GE`, có review từng file; không chép module nghiệp vụ, SP, schema, seed của GE | Chủ dự án |
| — | Giữ cách xếp thư mục hiện tại; không theo cây "Express / LeanDB" được đề xuất trong phiên. Đã lấy các phần hợp lý: `README.md` và `package.json` ở gốc, `.gitignore` chặn `~$*`, `database/scripts/`, `docs/operations/` | Agent đề xuất, chủ dự án xem lại |
| — | NestJS 12 là ESM thuần, nên import tương đối trong 35 file domain phải thêm đuôi `.js`. Đây là thay đổi cơ học, không đổi logic | Bắt buộc theo stack |
| — | Login ứng dụng chỉ có `EXECUTE` trên schema `dbo` + `VIEW DEFINITION`. Như vậy GV-03 được ép ở mức quyền CSDL | Agent đề xuất |
| — | Server chạy được khi chưa có DB: kết nối TypeORM mở muộn (`manualInitialization`), health báo `NOT_RUN` | Agent đề xuất |

### Review phần khung của `Premix_GE` (C5)

| File GE | Kết quả review | Cách đem sang |
|---|---|---|
| `database/procedure.service.ts` | **Lỗi:** khi có QueryRunner vẫn lấy pool của driver, nên SP "trong transaction" thực ra chạy ngoài transaction. Không khai kiểu tham số. Nhận tên SP bất kỳ | Viết lại: `server/src/database/procedure.service.ts` (tạo Request trên Transaction, bắt buộc khai kiểu, chỉ nhận tên `usp_…`) |
| `config/database.config.ts`, `database.module.ts` | **Có mật khẩu mặc định trong code**, DB mặc định `PremixTrack_DB`, sập khi không kết nối được DB | Viết lại: `config/configuration.ts` (không có mặc định cho bí mật, chặn DB cũ), `database/database.module.ts`, `database-connection.ts` |
| `common/interceptors/response-transform.interceptor.ts` | Đoán gói phản hồi theo tên trường `data`/`meta`: dữ liệu nghiệp vụ có trường `data` sẽ bị gói sai | Viết lại: `common/http/api-response.ts` (`ok()`, `paginated()` dùng `instanceof`), `response-envelope.interceptor.ts` |
| `common/filters/http-exception.filter.ts` | Chưa đổi `THROW 504xx` sang HTTP. Lấy chữ `error` của Nest ("Bad Request") làm mã lỗi | Viết lại: `common/http/http-exception.filter.ts` (G7, trùng khóa → 409, 500 không lộ SQL) |
| `common/interceptors/logging.interceptor.ts` | Chỉ ghi request thành công, request lỗi bị bỏ sót | Viết lại thành middleware `common/http/access-log.middleware.ts` (ghi khi response kết thúc) |
| `common/dto/pagination.dto.ts` | Chấp nhận pageSize bất kỳ. Bí danh `limit` gây rối | Viết lại: `common/pagination/pagination.ts` (đúng Tất cả / 50 / 20 / 10) |
| `common/utils/app-date.util.ts` | Đọc `process.env` trong hàm. `diffDays` dùng `Math.abs` | Thay bằng `todayIn` của FE (`common/time/today.ts`) + `AppClock` |
| `main.ts` (Swagger, helmet, prefix) | Dùng được. CORS mở cho mọi origin là không cần (client dùng proxy) | Lấy ý tưởng vào `app.setup.ts`, bỏ CORS |
| `client/vite.config.ts`, `index.css` | Vite + Tailwind 4 + proxy dùng được. `tsconfig` của GE thiếu `strict`. CSS khóa cứng nền sáng | Lấy cấu hình Vite. Bật `strict`. Sáng/tối theo máy |

## 3. Kết quả bước 0

### Đã làm
- `git init`, nhánh `dev`. `.gitignore` chặn `.env`, `node_modules`, `dist`, `*.bak`, dữ liệu thật, file tạm Office.
- Quy trình: `AGENTS.md`, `CLAUDE.md` (nạp `@.skill/skill.md`, `@.skill/Architechture.md`), `.agent/rules.md`, 3 skill (đã sửa phần stack; `verify-change` có bảng chốt G1–G10). Đã chép `.skill/`, `docs/references/`, `docs/domain/`, `docs/features/`, đặc tả 1.2, kế hoạch và danh sách công nghệ vào `docs/chuyen-giao/`.
- `server/`: NestJS 12 + `@nestjs/typeorm` (`synchronize: false`) + `mssql`, `@nestjs/config`, `@nestjs/swagger` (`/api/docs`), `class-validator`, `helmet`. Tiền tố `/api/v1`. Gói phản hồi `{ success, message, data, meta }` và lỗi `{ success:false, error }`. Exception Filter đổi THROW 50400/401/403/404/409. Có log truy cập, helper phân trang, `AppClock` theo `APP_TIMEZONE`, `GET /api/v1/health` (có kiểm DB và mức tương thích 150).
- `client/`: React 19 + Vite 8 + Tailwind 4, proxy `/api` → 3000, trang gọi health.
- `database/`: schema V3 (chép từ FE, áp Phụ lục A.4–A.12), ERD đã cập nhật, seed tách thành 2 file, script tạo login, `scripts/run-sql.ps1`, `baseline.json`, README cho `procedures/` và `migrations/`.
- Domain: 35 file từ FE vào `server/src/modules/<module>/domain/`, cùng 19 file test (17 test domain + `today` + `architecture` đã chỉnh), 2 fixture JSON.

### Nguồn đã chép (chỉ đọc, không sửa nguồn)
| Đích | Nguồn |
|---|---|
| `server/src/modules/*/domain/*.ts` (35 file) | `PremixTrack-FE/server/src/modules/{auth,blocks,dashboard,delivery-plan,demand-override,import,master-data,position,purchase-request}/domain/*.ts`. Chỉ đổi import `core/errors` → `common/errors.js` và thêm đuôi `.js`. Đã diff: cả 35 file giống FE nếu bỏ phần đổi import |
| `server/src/common/errors.ts` | `PremixTrack-FE/server/src/core/errors.ts` (chỉ sửa 2 dòng chú thích) |
| `server/src/common/time/today.ts` | `PremixTrack-FE/server/src/shared/time/today.ts` |
| `server/tests/unit/` (19 file) | `PremixTrack-FE/server/tests/unit/`: `auth-domain`, `blockRules`, `deliveryPlanRules`, `importDates`, `masterDataValidate`, `movementDomain`, `onHandDomain`, `poAge`, `poPendingDomain`, `positionDomain`, `positionExpected`, `projectStock`, `purchaseRequestRules`, `suggestDeliveries`, `suggestDeliveriesExpected`, `suggestPurchaseQty`, `userRules`, `today`, `architecture` (đã chỉnh cho `common/errors.ts`) |
| `server/tests/fixtures/*.json` | `PremixTrack-FE/server/tests/fixtures/position-expected.json`, `suggest-deliveries-expected.json` (sinh từ mock, dữ liệu ảo) |
| `database/schema/PremixTrack_V3_Schema.sql`, `…_ERD.mermaid` | `PremixTrack-FE/database/lean/PremixTrack_Lean_Schema.sql`, `PremixTrack_Lean_ERD.mermaid` |
| `database/seed/*.sql` | Phần INSERT cuối file schema của FE (55 dòng quyền: đã đối chiếu, khớp) |
| `.skill/` | `C:\Premix_GE\.skill\` |

### Kiểm tra đã chạy (15/10/2026, máy dev Windows 11, Node 24.18)
| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build` | PASS |
| `server/`: `npx tsc --noEmit` (src + tests) | PASS |
| `server/`: `npm test` | **PASS — 26 file, 358 test** (16/10/2026, sau khi thêm chốt chặn bảng chỉ thêm dòng; 15/10: 353). Trong đó 263 test từ 19 file chép của FE (domain + `today` + `architecture`). Phần còn lại là test khung và test tĩnh SQL: Exception Filter, phân trang + ValidationPipe, cấu hình, tên SP, e2e health, `schemaBaseline` (G2), `sqlGuards` (G1/G3/G7/G10, bảng chỉ thêm dòng `sys_Audit_Log`, `fact_Demand_Override`) |
| `server/`: `npm run test:db` | `NOT_RUN`: 2 file / 9 test báo `skipped` vì chưa có DB `PremixTrack_V3` và chưa có `server/.env` |
| `server/`: `npm run lint` (oxlint) | PASS, có 2 cảnh báo `no-new-array` trong `position/domain/suggestDeliveries.ts` chép từ FE (giữ nguyên, G4) |
| `client/`: `npm run build` | PASS |
| Gốc: `npm run build`, `npm test` | PASS |
| Server bản build, `GET /api/v1/health` (không có DB) | 200, `database.status = NOT_RUN`, `reason = "Chưa cấu hình kết nối CSDL (server/.env)"` |
| Server với DB cấu hình nhưng không tới được | 200, `database.status = DOWN`, lý do `ESOCKET` (không lộ host) |
| Server với `DB_NAME=PremixTrackDB` | Từ chối khởi động |
| Route không có | 404, gói lỗi chuẩn. Có header của helmet. Log truy cập ghi cả request lỗi |
| Trình duyệt: client 5173 → proxy → server 3000 | Trang hiện "Ứng dụng chạy, CSDL chưa sẵn sàng", CSDL `NOT_RUN` kèm lý do |
| Thử chốt chặn: tạo tạm SP có `GREATEST`, `/ 30`, `RAISERROR`, chữ hỏng | `sqlGuards` báo 4 test FAIL như mong đợi. Đã xóa file tạm |
| `database/scripts/run-sql.ps1` (xem trước) | In đúng thứ tự schema → login → seed (procedures: chưa có file) |

### Chưa chạy (`NOT_RUN`)
- **Tạo DB, login, chạy schema và seed trên SQL Server:** chờ chủ dự án duyệt (ràng buộc của task). Lệnh đã soạn sẵn ở `docs/operations/local-development.md` mục 3.
- **Script schema chưa chạy thử trên SQL Server lần nào.** Phần chép từ FE đã từng chạy, nhưng phần mới thêm (sys_Audit_Log, 4 cột, IsActive, đoạn THROW chặn chạy lại, COMPATIBILITY_LEVEL) chưa được SQL Server kiểm cú pháp.
- `npm run test:db` (G2 trên DB, G1 trên `sys.sql_modules`, G8 sandbox, login ứng dụng không SELECT được bảng): chạy sau khi tạo DB.
- `GET /api/v1/health` với DB thật (UP, compat 150).

### Ghi chú cho các bước sau
- Có 13 file domain không có test domain riêng, vì ở FE chúng được kiểm qua test service hoặc parser (sẽ viết lại theo NestJS ở bước của module đó): `auth/permissions`, `dashboard/summarizeByLevel`, `demand-override/overrideRules`, `import/{dailySet,forecast,poReceipt,qualityChecks,rowIssue,transfer}`, `master-data/{catalogRules,systemConfigRules,thresholdRules}`, `position/demandOverride`.
- `systemConfigRules.ts` của FE mới kiểm 12 tham số. 4 tham số BR-37 → BR-40 sẽ thêm ở bước 12, kèm test tính tay.
- Swagger `/api/docs` đang mở cho mọi người. Bước F01 sẽ giới hạn bằng quyền `api-docs.view`.
- Thư viện mới đều nằm trong danh sách công nghệ: NestJS, TypeORM, mssql, @nestjs/config, @nestjs/swagger, class-validator, class-transformer, helmet, vitest, supertest, oxlint, prettier, @nestjs/cli, vite, typescript, React, Tailwind. Chưa cài: `@nestjs/jwt`, `bcryptjs`, `multer`, `xlsx`, `axios`, `react-router-dom`, `lucide-react`; sẽ cài khi tới bước cần.

## 4. Việc chờ chủ dự án
1. ~~Review, commit bước 0, tạo repo GitHub, push `dev`~~ (xong 15–16/10/2026).
2. Duyệt và chạy lệnh tạo DB `PremixTrack_V3` + login + seed (`docs/operations/local-development.md` mục 3). Sau đó chạy `npm run test:db` và kiểm health.
3. Trả lời trong `docs/open-questions.md`: Q-001 (số CHECK, UNIQUE của baseline), Q-002 (health đọc metadata); Q-003 (chống ghi đè lưới F07, chốt trước bước 10); Q-004 (mức WARNING/ERROR của kiểm chéo, chốt trước bước 5; chưa chốt thì giữ toàn bộ WARNING như FE).
4. Câu hỏi gửi giảng viên vẫn đang treo: Q-N02 (công thức ở domain), Q-N03 (2022 + compat 150), Q-N04, Q-N05, R1 (`xlsx`).
