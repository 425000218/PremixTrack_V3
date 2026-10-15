# Tiến độ PremixTrack bản 3

Cập nhật: 16/10/2026 · Nhánh `dev`, đã push lên `origin` (GitHub `425000218/PremixTrack_V3`) · Hạn: đóng băng code 09/11/2026, nộp khoảng 25/11/2026.

## 1. Đang ở đâu

**Bước 1 (F01a): xong phần code, đã commit `e15b98f` và push lên `origin/dev` (16/10/2026).** Còn chờ chủ dự án:

- duyệt và chạy SP lên CSDL;
- tạo ADMIN đầu tiên;
- chạy `test:db` (mục 3b).

Bước kế tiếp là bước 2 F01b (quản lý tài khoản và audit log), làm ở phiên mới.

| Bước | Nội dung | Trạng thái |
|---|---|---|
| 0 | Khung NestJS + client, baseline CSDL, seed, test DB trong transaction, chép domain + test domain | `READY_FOR_REVIEW` (phần chạy trên DB: `NOT_RUN`) |
| 1 | F01a: đăng nhập, xem mình, đổi mật khẩu, đăng xuất, Guard toàn cục, rate limit, audit, CLI tạo ADMIN, giao diện đăng nhập | `READY_FOR_REVIEW` (phần chạy trên DB: `NOT_RUN`) |
| 2 → 15 | Theo `docs/chuyen-giao/KE-HOACH-XAY-DUNG-LAI.md` mục 4 | Chưa làm |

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
- Swagger `/api/docs` vẫn mở cho mọi người: Bearer chỉ trong bộ nhớ nên không giới hạn được bằng `api-docs.view` khi mở thẳng trang (Q-005).
- Thư viện mới đều nằm trong danh sách công nghệ: NestJS, TypeORM, mssql, @nestjs/config, @nestjs/swagger, class-validator, class-transformer, helmet, vitest, supertest, oxlint, prettier, @nestjs/cli, vite, typescript, React, Tailwind. Đã cài ở bước 1: `@nestjs/jwt`, `bcryptjs`. Chưa cài: `multer`, `xlsx`, `axios`, `react-router-dom`, `lucide-react`; sẽ cài khi tới bước cần.

## 3b. Kết quả bước 1 — F01a (16/10/2026)

Plan, quyết định D1–D10, User Story, AC Given-When-Then: `docs/plans/TASK-B01-plan.md`.

### Quyết định chủ dự án chốt trong phiên
| Quyết định | Nội dung |
|---|---|
| Lưu token ở client | Chỉ trong bộ nhớ. Không dùng localStorage, sessionStorage hay cookie. F5 là phải đăng nhập lại |
| Hạn token | `JWT_EXPIRES_IN` trong `.env`, mặc định `8h`, để đổi về sau không cần sửa code |
| Đổi mật khẩu | Thu hồi mọi token phát trước lúc đổi (kể cả máy khác), trả token mới cho phiên hiện tại |

### Đã làm
- **SP** (5 file):
  - `database/procedures/audit/usp_Audit_Write.sql`: chỉ INSERT.
  - `database/procedures/auth/usp_Auth_GetUserForLogin.sql`: là SP duy nhất trả hash, và hash chỉ dùng trong server.
  - `usp_Auth_GetCurrentUser`: người dùng + vai trò + phạm vi + nhà máy + quyền trong một lần gọi, không có hash.
  - `usp_Auth_ChangePassword`: nhận hash, ghi kèm nhật ký trong một transaction.
  - `usp_Auth_CreateInitialAdmin`: dùng `UPDLOCK, HOLDLOCK` để không tạo hai ADMIN.
  - Tất cả có TRY/CATCH và chỉ THROW 504xx.
- **Server, module `modules/auth/` theo 3 lớp:**
  - Controller + DTO.
  - Guard toàn cục mặc định từ chối; route công khai phải gắn `@Public()`. Kiểm 401 trước, 403 sau.
  - 5 service.
  - Domain mới `loginThrottle.ts`: 5 lần sai / 15 phút / IP, có test đáp án tính tay.
  - `ports.ts`, repository gọi SP.
  - Hạ tầng: bcrypt 12 vòng, JWT HS256 cố định khi ký và khi kiểm, payload chỉ có `sub` và `jti`, kho thu hồi trong bộ nhớ.
- **Dùng chung:**
  - `common/audit/` (cổng `AuditWriter` + `usp_Audit_Write`).
  - `TooManyRequestsError` → 429 kèm `Retry-After`.
  - `common/http/swagger.ts` (mô tả gói phản hồi).
  - `config/config.module.ts`.
  - Cấu hình `JWT_SECRET`, `JWT_EXPIRES_IN`.
- **API:**
  - `POST /api/v1/auth/login`
  - `GET /api/v1/auth/me`
  - `POST /api/v1/auth/change-password`
  - `POST /api/v1/auth/logout`
- **CLI:** `npm run create-admin` (hỏi mật khẩu không hiện chữ, nhập 2 lần).
- **Client:**
  - Trang đăng nhập; trang "Tài khoản của tôi" gọi `/auth/me`; hộp đổi mật khẩu; đăng xuất.
  - API trả 401 → về trang đăng nhập kèm thông báo. 403 → chỉ báo lỗi, không chuyển trang.
- **Thư viện mới:** `@nestjs/jwt` 12.0.3, `bcryptjs` 3.0.3. Cả hai đều có trong danh sách công nghệ.

### Kiểm tra đã chạy (16/10/2026, máy dev Windows 11, Node 24.18, chưa có `server/.env`)
| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build`, `npx tsc --noEmit` | PASS |
| `server/`: `npm test` | **PASS: 32 file, 482 test. Tất cả là unit, test tĩnh trên file và e2e với repository giả; không test nào chạm SQL Server** (trước bước 1 có 358 test) |
| `server/`: `npm run lint` | PASS, vẫn chỉ 2 cảnh báo cũ trong `suggestDeliveries.ts` chép từ FE |
| `client/`: `npm run build` | PASS |
| e2e `tests/e2e/auth.e2e.test.ts` (30 test) | **Chạy qua HTTP thật.** Controller, DTO, Guard, Service, bcrypt, JWT, Exception Filter là code thật. **Repository tài khoản và nhật ký là bản giả trong bộ nhớ.** Người dùng giả của 4 vai trò lấy quyền từ fixture `tests/fixtures/seedRoles.ts`. Fixture này khớp với **file** `database/seed/02_sys_Role.sql`: đã có test tĩnh đọc file seed và so. Tức là kiểm được logic phân quyền theo ma trận seed, **chưa** kiểm SP `usp_Auth_GetCurrentUser` trên DB. PASS các ca: (1) sai mật khẩu, tên không có, tài khoản khóa → cùng một thông báo 401; (2) 400 khi dữ liệu sai; (3) 401 khi không token, token rác, hết hạn, HS512, `alg: none`, sai khóa; (4) 403 khi thiếu quyền (qua `ProbeController`, chỉ có trong file test); (5) A6; (6) đăng xuất → 401; (7) đổi mật khẩu sai → 400, đúng → token cũ 401, token mới 200; (8) lần sai thứ 6 → 429 kèm `Retry-After`; (9) `X-Forwarded-For` giả không né được 429; (10) log và nhật ký không chứa mật khẩu, token, hash; (11) Swagger có 4 endpoint `/auth`; (12) ứng dụng thật không có route `/probe` |
| Test tĩnh `tests/unit/clientTokenStorage.test.ts` | PASS: `client/src` không dùng localStorage, sessionStorage, `document.cookie`, IndexedDB, Cache Storage. Dùng thay cho kiểm bằng trình duyệt tự động, vì Playwright chưa có trong danh sách công nghệ |
| Thử "đột biến" code, mỗi lần một chỗ rồi khôi phục: (1) bỏ `algorithms: ['HS256']`; (2) tắt chặn 429; (3) `console.log` mật khẩu; (4) ghi mật khẩu qua `Logger` của Nest; (5) thêm `sessionStorage` vào client | Mỗi đột biến đều làm test liên quan báo FAIL, đúng như mong đợi. Code đã khôi phục |
| CLI không có DB: thiếu tham số; nhập mật khẩu qua ống dẫn | In cách dùng (mã 2); báo "Chưa cấu hình kết nối CSDL (server/.env)" (mã 1) |
| Trình duyệt, kiểm tay một lần: client 5173 → server 3000, chưa có DB | Trang đăng nhập hiện ra. Bấm đăng nhập khi form trống thì báo lỗi ngay ở giao diện. Gửi đăng nhập thì nhận 500 với thông báo chung (vì không có DB), không lộ chi tiết. Storage và cookie trống. Hai điểm này nay đã có test tự động ở hai dòng trên |

### Chốt chặn G1–G10 (bước 1)
| # | Trạng thái |
|---|---|
| G1 | PASS trên file (quét `.sql`). Quét `sys.sql_modules` trên DB: `NOT_RUN` |
| G2 | PASS: không đổi schema, `baseline.json` giữ nguyên |
| G2a | PASS: SP chỉ INSERT vào `sys_Audit_Log` (`sqlGuards`) |
| G3 | PASS: SP chỉ trả dữ liệu thô |
| G4 | PASS: không sửa domain chép từ FE; domain mới `loginThrottle.ts` có test đáp án tính tay |
| G5 | PASS: Guard toàn cục mặc định từ chối; tài khoản khóa, phạm vi nhà máy lạ → 401 (unit, e2e với repository giả) |
| G6 | PASS: không thêm chức năng ngoài đặc tả |
| G7 | PASS: chỉ THROW 50400/50401/50409; 429 có gói lỗi chuẩn |
| G8 | Phần tĩnh PASS: test DB mới dùng `withRollback`, không có script ghi thẳng. Phần chạy thật: `NOT_RUN` (test đã viết, chờ DB) |
| G9 | Không áp dụng: không có ngày nghiệp vụ |
| G10 | PASS trên file (chỉ dùng `STRING_AGG … WITHIN GROUP`, có từ SQL Server 2017). Kiểm compat 150 trên DB: `NOT_RUN` |

### Chưa chạy (`NOT_RUN`)
- Chạy 5 SP lên SQL Server (`run-sql.ps1 -Step procedures -Execute`), tạo ADMIN đầu tiên: chờ chủ dự án duyệt (lệnh ở `docs/operations/local-development.md` mục 4). **5 SP chưa được SQL Server kiểm cú pháp lần nào.**
- `npm run test:db`: 3 file / 21 test báo `skipped` vì chưa có DB và `server/.env`. Trong đó `tests/db/auth.db.test.ts` (12 test) kiểm cột trả về của từng SP, quyền của 4 vai trò, nhật ký cùng transaction, THROW 50400/50401/50409, và login ứng dụng không đọc được `sys_User`.
- Đăng nhập thật trên giao diện bằng tài khoản trong CSDL.

### Giới hạn đã biết
- Danh sách token thu hồi (đăng xuất, đổi mật khẩu) và bộ đếm lần sai nằm trong bộ nhớ: khởi động lại server là mất. Token đã đăng xuất dùng lại được tới hết hạn 8h.
- Khi chưa có DB, đăng nhập trả 500 với thông báo chung. Health vẫn báo `NOT_RUN` đúng.
- `/api/docs` chưa giới hạn quyền `api-docs.view` (Q-005). IP sau reverse proxy chưa xử lý (Q-006).

## 4. Việc chờ chủ dự án
1. ~~Review, commit bước 0, tạo repo GitHub, push `dev`~~ (xong 15–16/10/2026).
2. Duyệt và chạy lệnh tạo DB `PremixTrack_V3` + login + seed (`docs/operations/local-development.md` mục 3). Sau đó chạy `npm run test:db` và kiểm health.
3. Trả lời trong `docs/open-questions.md`: Q-001 (số CHECK, UNIQUE của baseline), Q-002 (health đọc metadata); Q-003 (chống ghi đè lưới F07, chốt trước bước 10); Q-004 (mức WARNING/ERROR của kiểm chéo, chốt trước bước 5; chưa chốt thì giữ toàn bộ WARNING như FE).
4. Câu hỏi gửi giảng viên vẫn đang treo: Q-N02 (công thức ở domain), Q-N03 (2022 + compat 150), Q-N04, Q-N05 (bước 1 làm theo JWT Bearer), R1 (`xlsx`).
5. Bước 1 (đã commit `e15b98f`): duyệt và chạy `run-sql.ps1 -Step procedures -Execute`; thêm `JWT_SECRET` vào `server/.env`; tạo ADMIN đầu tiên bằng `npm run create-admin`; chạy `npm run test:db`; đăng nhập thử trên giao diện (`docs/operations/local-development.md` mục 4).
6. Trả lời Q-005 (giới hạn `/api/docs`) và Q-006 (`trust proxy`, chốt trước khi triển khai).
