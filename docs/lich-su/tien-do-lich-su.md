# Lịch sử tiến độ (lưu trữ, không nạp tự động)

Tách khỏi `docs/tien-do.md` ngày 10/11/2026. Phần dưới đường kẻ là bản sao nguyên văn của `docs/tien-do.md` tại `dev` `d085042` (không sửa một byte). Trạng thái hiện hành ở `docs/tien-do.md`; mục mới đánh số L1, L2... ở cuối file (xem AGENTS.md).

---

# Tiến độ PremixTrack bản 3

Cập nhật: 10/11/2026 (mục 3z8: PR #76 → #109, file chốt dự báo, khung giao diện, thanh bên và thanh trên cố định, chặn leo thang đặc quyền BR-59, deploy tới `c0f101e`) · Nhánh chính `dev` · Mỗi task một nhánh con + PR (GitHub `425000218/PremixTrack_V3`) · Hạn: đóng băng code 20/11/2026 (dời từ 09/11, chủ dự án 05/11), nộp 25/11/2026 (chủ dự án xác nhận 06/11).

## 1. Đang ở đâu

**Đã ở `dev`: bước 0–4, tra cứu Điều chuyển (TO), đồng bộ nghiệp vụ từ FE, quy trình 6 bước (WP0 → WP8), bước 5a (ma trận quyền), bước 5 (F03b). Bước 6 (F04a Vị thế) xong ở PR #33, mục 3n. Bước 10 (F07 kế hoạch giao tuần) xong ở PR #39, mục 3t. Bước 13 (F04c dự phóng 28 ngày, đề xuất lịch giao): xong trên nhánh `feat/b16-du-phong-de-xuat`, chờ PR, mục 3u (không đổi SP).** DB `PremixTrack_V3` đã dựng và có dữ liệu demo (mục 3g). `npm run test:db` PASS 65/65 (25/10/2026, đã gồm bước BR-48). **Trạng thái mới nhất (08/11/2026): xem mục 3z8** (PR #76 → #95, deploy `10c91d1`; `test:db` 261 PASS, 1 FAIL do vai trò tự tạo `FULL`, đã sửa ở #94, chờ chạy lại).

PR đã merge vào `dev` (GitHub `425000218/PremixTrack_V3`):

| PR | Nội dung | Ngày |
|---|---|---|
| #1 – #4 | Quy trình PR bản nhẹ + CI, bước 2 F01b (#1); tài liệu tham khảo (#2); bước 3 F02a (#3); sửa 2 test `test:db` nhạy collation (#4) | 17/10 |
| #5 | Bước 4 F03a: nạp Master Data | 18/10 |
| #6 | Quy trình PR cho dự án một người: tác giả tự merge khi CI xanh | 24/10 |
| #7 | Đồng bộ nghiệp vụ từ FE: BR-48 → BR-51 (đổi mã "Dữ liệu cũ" thành BR-48, cảnh báo tồn BR-49 → BR-51), 4 cột `cfg_System` | 24/10 |
| #8 | Tra cứu Điều chuyển nội bộ (TO), BR-42 → BR-47; chốt BR-47; sửa BR-20a theo `ReceivedQtyKg` (Q-015) | 25/10 |
| #9 | Rule: phản biện thẳng, đo trước khi tối ưu; gộp quy trình PR | 25/10 |
| #10 | Rule: agent tự merge PR khi CI xanh và `verify-change` đạt | 25/10 |
| #11 | Thêm `docs/nhat-ky-prompt.md` (nhật ký prompt, bước 0 → 3; chưa bổ sung bước 4 trở đi) | 25/10 |
| #12 | BR-48 "Dữ liệu cũ": `GET /data-freshness`, SP `usp_DataFreshness_Get`, thanh cảnh báo; cập nhật tiến độ | 25/10 |
| #13 | Dọn file thừa (việc F): bỏ `TASK-B01..B04-plan.md`, `docs/references/skill.md`, `Architechture.md`; link sang lịch sử git (`git show 6efc713:...`) | 25/10 |
| #14 | Rà quy trình 6 bước: `USER-STORIES.md` 1.1, đặc tả 1.3, ma trận quyền mới, BR-52, BR-53 (chỉ tài liệu; mục 3i) | 25/10 |
| #15 | Plan quy trình 6 bước (`TASK-QUY-TRINH-6-BUOC-plan.md`) | 25/10 |
| #16 | Cài Playwright MCP cục bộ (kiểm giao diện bằng Chrome thật) | 25/10 |
| #17 – #25 | Quy trình 6 bước WP0 → WP8: chốt đầu vào, khả thi, actor và quyền, truy vết AC, User Flow, Gói module (I-P-O), SRS và mẫu prompt, điều kiện sẵn sàng code, nghiệm thu (chỉ tài liệu; mục 3j) | 25/10 |
| #26 | Chủ dự án duyệt 11 Gói module, SRS, flow, bảng truy vết (Q-022) | 25/10 |
| #27 | Bước 5a: ma trận quyền mới (seed 54 dòng, migration 003, ADMIN bộ 20 quyền cố định, `audit.view`; mục 3k) | 25/10 |
| #28 | Quy tắc gộp việc nhỏ vào PR của task kế tiếp; ghi Playwright MCP đã chạy | 25/10 |

**BR-48 "Dữ liệu cũ"** xong, PR #12 (nhánh `feat/b06-du-lieu-cu`, mục 3h). Bước kế tiếp theo kế hoạch: F03b (bộ 5 file ngày chốt + Forecast + lịch sử nạp); V3 chưa có bộ nạp TO, dữ liệu TO demo đang nạp tay.

| Bước | Nội dung | Trạng thái |
|---|---|---|
| 0 | Khung NestJS + client, baseline CSDL, seed, test DB trong transaction, chép domain + test domain | `READY_FOR_REVIEW` (`test:db` PASS 17/10/2026) |
| 1 | F01a: đăng nhập, xem mình, đổi mật khẩu, đăng xuất, Guard toàn cục, rate limit, audit, CLI tạo ADMIN, giao diện đăng nhập | `READY_FOR_REVIEW` (`test:db` PASS 17/10/2026) |
| 2 | F01b: danh sách tài khoản (phân trang, sắp xếp, lọc, tìm), tạo, sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa khi chưa có dữ liệu, A7, nhật ký; `GET /roles`, `GET /factories`; router, bảng dùng chung, màn hình Tài khoản | `READY_FOR_REVIEW` (`test:db` PASS 17/10/2026; ở `dev` qua PR #1) |
| 3 | F02a: danh mục chỉ xem — `GET /materials` (+ `/categories`), `/suppliers`, `/factory-materials`, mở rộng `/factories`; 4 SP mới; màn hình "Danh mục" 4 tab | `READY_FOR_REVIEW` (`test:db` PASS 17/10/2026; ở `dev` qua PR #3) |
| 4 | F03a: nạp Master Data — xem trước, ghi (BR-31, BR-31a), lưu file gốc; 4 kiểu TVP + 2 SP; màn hình "Nạp dữ liệu" tab Master Data | `DONE` (ở `dev` qua PR #5; `test:db` PASS 46/46 18/10/2026) |
| TO | Tra cứu Điều chuyển nội bộ: `GET /transfers`, chi tiết; 2 SP; migration 001, 002; màn hình "Điều chuyển" | `DONE` (PR #8; `test:db` PASS 62/62 25/10/2026) |
| BR-48 | Dữ liệu cũ: `GET /data-freshness`, SP `usp_DataFreshness_Get`; thanh cảnh báo | `READY_FOR_REVIEW` (PR #12; `test:db` PASS 65/65 25/10/2026; mục 3h) |
| 5a | Ma trận quyền mới: seed 54 dòng, migration 003, `audit.view`, ADMIN bộ 20 quyền cố định | `DONE` (PR #27; `test:db` PASS 65/65 sau migration 26/10/2026; mục 3k) |
| 5 | F03b: bộ 5 file ngày chốt (một transaction, nạp bù BR-38), Forecast, lịch sử nạp; 9 kiểu TVP + 15 SP mới; 4 tab giao diện | `READY_FOR_REVIEW` (PR #29; `test:db` PASS 77/77 ngày 26/10/2026, mục 3m) |
| 6 | F04a: bảng vị thế, chi tiết cặp, ngày chốt; 2 SP mới; màn hình "Vị thế" | `DONE` (PR #33; `test:db` PASS 84/84 ngày 26/10/2026, mục 3n) |
| 7 | F05: Bảng điều khiển (`GET /dashboard/summary`, màn hình trang chủ); không SP mới | `READY_FOR_REVIEW` (PR #34; kiểm giao diện Playwright 4 vai trò + 375px PASS 26/10/2026, mục 3o) |
| 8 | F06: Tồn bị khóa (`GET /blocks`, `POST /blocks`, `POST /blocks/:id/release`; 3 SP mới; màn hình "Tồn bị khóa") | `READY_FOR_REVIEW` khi PR mở (SP chưa chạy lên DB; mục 3p) |
| 9 | F02b: cấu hình chung, ngưỡng theo cặp, thuộc tính NL / NCC, bật/tắt theo dõi cặp (BR-52); 8 SP mới; 6 tab Danh mục | `READY_FOR_REVIEW` khi PR mở (SP chưa chạy lên DB; mục 3q) |
| 11 | F08: Đề nghị mua (`GET /purchase-requests/suggestions`, `GET`, `POST`, `PUT /:id/status`, `POST /export`; 4 SP + 1 TVP mới; màn hình "Đề nghị mua") | `READY_FOR_REVIEW` (PR #37; `test:db` PASS 147/147 ngày 27/10/2026, giao diện DB thật 4 vai trò PASS; mục 3r) |
| 12 | F04b: nhu cầu tháng sửa tay (`GET /demand-overrides`, `/history`, `POST`), cờ PO trễ, cờ BR-49 → BR-51 trên bảng vị thế; 3 SP mới + sửa `usp_Position_LoadSnapshot` (12 tập); mục "Nhu cầu tháng" ở chi tiết cặp | `READY_FOR_REVIEW` (PR #38; SP đã chạy, `test:db` PASS 163/163 ngày 27/10/2026; giao diện DB thật 4 vai trò PASS; mục 3s) |
| 13 | F04c: dự phóng 28 ngày ở chi tiết cặp (`projection`), `GET /delivery-plans/suggestions`, nút "Đề xuất" trên lưới tuần, khung thiếu nguồn; không SP mới | `DONE` (PR #40 đã merge, merge commit 9aaa22c, CI xanh; mục 3u). `NOT_RUN` còn lại: giao diện sau Lưu của AC-LOC-01.1 và AC-SUP-06.1 (không ghi DB), nền tối, ADMIN trên giao diện (kiểm bằng API: 403), execution plan `usp_Position_LoadSnapshot` |
| 14 | F01c + M09: vai trò và ma trận quyền (`GET/POST/PUT/DELETE /roles`, `GET /permissions`), xem nhật ký (`GET /audit-logs`, quyền `audit.view`); 5 SP + 1 kiểu TVP mới, sửa `usp_Role_List`; màn hình "Phân quyền" (danh sách, ma trận) và "Nhật ký" | `READY_FOR_REVIEW` khi PR mở (`test:db` PASS 216/216 ngày 27/10/2026 sau khi sửa SP; giao diện DB thật 4 vai trò, 375px, nền tối PASS; mục 3v) |
| Auth | Refresh token HttpOnly (Q-012 Hybrid, US-ALL-03): migration 006, `sys_Refresh_Token`, 4 SP, `POST /auth/refresh`, giao diện tự làm mới phiên | `DONE` ([PR #49](https://github.com/425000218/PremixTrack_V3/pull/49) đã merge 01/11/2026; `test:db` PASS 253/253 + ca reuse 16/16; mục 3z3) |
| 15 | F08b: danh sách cần mua (bảng `fact_Purchase_Need`, mã `purchase-need.*`, 3 SP; sau đó API và tab ở Đề nghị mua) | Đã duyệt 27/10/2026 (Q-027, Q-028). `READY_FOR_REVIEW` (CSDL, API, giao diện; `test:db` PASS 235/235; mục 3w) |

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

## 2b. Quyết định 17/10/2026 — quy trình Pull Request bản nhẹ

| # | Quyết định | Ai chốt |
|---|---|---|
| PR-1 | Từ bước 3, mỗi task một nhánh con cắt từ `dev` (`feat/bNN-<mô-tả>`; việc quy trình, tài liệu: `chore/<mô-tả>`) và một PR vào `dev`. Mô tả PR là phần bàn giao theo mẫu của skill `verify-change`. Ghi ở `.agent/rules.md` mục Git, `AGENTS.md` mục "Phiên làm việc", `.claude/skills/verify-change/SKILL.md` | Chủ dự án |
| PR-2 | Agent được commit, push nhánh con, mở PR cuối task. Agent không push thẳng `dev`, không approve, không bật auto-merge. (Đã sửa ở PR-5: tác giả tự merge khi CI xanh.) Không bắt approve, vì tác giả PR không tự approve được trên GitHub | Chủ dự án |
| PR-3 | Thêm GitHub Actions `.github/workflows/ci.yml`: khi có PR vào `dev`, chạy trên `ubuntu-latest`, Node 24: `server/`: `npm ci`, `build`, `npm test`, `lint`; `client/`: `npm ci`, `build`; cả hai chạy `npm audit --audit-level=high` chỉ để cảnh báo (`continue-on-error`). Không chạy `test:db`, không dùng secret. Không gitleaks, không coverage (chưa có trong danh sách công nghệ); thay bằng test tĩnh `server/tests/unit/noSecretsInRepo.test.ts` (không file `.env`, không `JWT_SECRET=`/`DB_PASSWORD=` có giá trị, không `Password=`/`PWD=` trong chuỗi kết nối, không khóa PEM; đã thử đột biến, test báo FAIL). Mô tả PR thêm mục "SP thay đổi". Đã ghi vào danh sách công nghệ (dòng 22), chờ thầy duyệt | Chủ dự án duyệt ("ok, duyệt qua phiên mới Thêm quy trình PR + CI cho PremixTrack V3") |
| PR-4 | Tài khoản `425000218` là tài khoản sinh viên (Copilot Student đang bật) và **bật được bảo vệ nhánh** cho repo private: ngày 17/10/2026, `gh api …/branches/dev/protection` trả 404 "Branch not protected" (gói Free sẽ trả 403 "Upgrade to GitHub Pro"). Sau khi PR đầu tiên chạy CI, đặt ruleset cho `dev`: bắt qua PR, bắt 2 check `server (build, test, lint)` và `client (build)` xanh, chặn force-push và xóa nhánh, **không** bắt approve (tác giả PR không tự approve được). Tên check là `name:` của job trong `ci.yml`, đổi tên job thì phải sửa ruleset | Chủ dự án tự đặt (mục 4) |
| PR-5 | Dự án một người: sửa PR-2. Tác giả tự merge PR vào `dev` khi CI xanh và `verify-change` đạt (merge thường). Vẫn giữ nhánh con và PR (CI gate, điểm quay lui, mô tả bàn giao). Không đặt yêu cầu approval cho `dev`; ruleset ở PR-4 chỉ bắt CI xanh. Sửa ở `.agent/rules.md`, `AGENTS.md`, `.claude/skills/verify-change/SKILL.md` | Chủ dự án (24/10/2026, chọn phương án 1) |

Áp dụng lần đầu: nhánh `chore/quy-trinh-pr`. Nhánh này cắt từ `dev` ở máy, nên **có cả 2 commit bước 2 chưa push** (`ac8b4b6`, `1f4f443`). PR đầu tiên vì thế hiện cả diff bước 2. Merge PR này cũng là đưa bước 2 lên `origin/dev`.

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
- `systemConfigRules.ts` của FE mới kiểm 12 tham số. 4 tham số BR-49 → BR-51, BR-48 sẽ thêm ở bước 12, kèm test tính tay.
- Swagger `/api/docs` vẫn mở cho mọi người: Bearer chỉ trong bộ nhớ nên không giới hạn được bằng `api-docs.view` khi mở thẳng trang (Q-005).
- Thư viện mới đều nằm trong danh sách công nghệ: NestJS, TypeORM, mssql, @nestjs/config, @nestjs/swagger, class-validator, class-transformer, helmet, vitest, supertest, oxlint, prettier, @nestjs/cli, vite, typescript, React, Tailwind. Đã cài ở bước 1: `@nestjs/jwt`, `bcryptjs`. Chưa cài: `multer`, `xlsx`, `axios`, `react-router-dom`, `lucide-react`; sẽ cài khi tới bước cần.
- Backup DB `PremixTrack_V3` trước khi chạy migration đổi schema hoặc nạp dữ liệu thật. Chạy procedures (`CREATE OR ALTER`) không cần backup.
- Sau bước 4–5 (nạp Master Data, bộ file thật): chạy lại `npm run test:db` và kiểm tay SP trên dữ liệu thật trước khi merge PR. Không chép dữ liệu thật vào `tests/`.
- PR có đổi SP: chủ dự án chạy `npm run test:db` ở máy và dán kết quả vào mục "SP thay đổi" của mô tả PR (CI không có SQL Server).
- **Khi chuyển public (sau khi nộp)** — chủ dự án chốt 17/10/2026:
  - `docs/references/Swagger_OpenAPI_json.md` là tài liệu tham khảo của một dự án khác. Đã bỏ khỏi repo bằng commit mới và thêm vào `.gitignore`, nhưng file **vẫn còn trong lịch sử** (commit đầu tiên của bước 0, PR #1). Vì vậy **không chuyển repo này sang public**.
  - Cách public: tạo một repo public mới từ bản code cuối, chỉ có một commit đầu tiên, không mang lịch sử cũ. Repo private hiện tại giữ nguyên làm bằng chứng quá trình (GV-16).
  - Trước khi public, rà lại `docs/references/` (tài liệu của giảng viên) và đặc tả nghiệp vụ (thông tin doanh nghiệp).

## 3b. Kết quả bước 1 — F01a (16/10/2026)

Plan, quyết định D1–D10, User Story, AC Given-When-Then: plan TASK-B01 (đã xóa khỏi cây thư mục; đọc bản lưu bằng `git show 6efc713:docs/plans/TASK-B01-plan.md`).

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
- `/api/docs` chưa giới hạn quyền `api-docs.view`: chủ dự án chốt 28/10/2026 để luôn mở (Q-005). IP sau reverse proxy: `TRUST_PROXY` đã có (RS-03), bật khi deploy (Q-006, Q-058).

## 3c. Kết quả bước 2 — F01b (17/10/2026)

Plan, quyết định D1–D9, User Story, AC Given-When-Then, I-P-O, User Flow: plan TASK-B02 (đã xóa khỏi cây thư mục; đọc bản lưu bằng `git show 6efc713:docs/plans/TASK-B02-plan.md`).

### Quyết định chủ dự án chốt trong phiên
| # | Nội dung |
|---|---|
| D1 | Xóa tài khoản (D3): **nhật ký thao tác cũng tính là dữ liệu**. Lý do: `sys_Audit_Log.UserID` có FK tới `sys_User`, mà nhật ký lại là bảng chỉ thêm dòng. Hệ quả: chỉ xóa được tài khoản chưa đăng nhập lần nào. Không đổi schema |
| D2 | Làm sớm `GET /roles` (quyền `role.view` **hoặc** `user.view`) và `GET /factories` (A5, lọc theo phạm vi nhà máy) để có ô chọn |
| D3 | Đặt lại mật khẩu cho người khác: thu hồi mọi token của người đó |
| D4 | Cài `react-router-dom` 7.18.4 (có trong danh sách công nghệ) |

### Đã làm
- **SQL**: kiểu `_types/IdList.sql` (TVP); 7 SP `usp_User_*`, `usp_Role_List`, `usp_Factory_List`.
  - Mọi SP ghi đều có TRY/CATCH, transaction, ghi nhật ký SUCCESS cùng transaction và chỉ THROW 504xx.
  - Đọc rồi ghi thì khóa `UPDLOCK, HOLDLOCK`.
  - Sắp xếp động bằng `CASE`, không dùng SQL động.
  - Tìm kiếm thoát ký tự `%`, `_`, `[`.
- **Server, module `auth`**:
  - 7 service (danh sách, tạo, sửa, gán nhà máy, đặt lại mật khẩu, xóa, danh sách vai trò); `UsersController`, `RolesController`; DTO; 2 repository.
  - Domain mới `userDataUsage.ts`: nhãn 10 loại dữ liệu của D3.
  - Decorator `@RequireAnyPermission`.
  - A7 và quy tắc tự thao tác dùng hàm đã chép từ FE (`userRules.ts`, không sửa).
- **Server, module `master-data` (mới)**: `GET /factories`.
- **Dùng chung**: `ApiListEnvelope` (Swagger cho danh sách có `meta`).
- **Sửa lỗi bước 1 lộ ra ở bước này**:
  - Lỗi: đăng nhập lại trong **cùng giây** với lúc thu hồi token (đổi hoặc đặt lại mật khẩu) thì token mới bị thu hồi nhầm, vì `iat` chỉ chính xác tới giây.
  - Sửa: `LoginService` phát token với `iat` là giây kế tiếp khi mốc thu hồi nằm trong cùng giây (`issuedAfterForLogin`). `TokenRevocationStore` thêm `revokedUpTo`. Có test hồi quy và test đáp án tính tay.
- **Client**:
  - `react-router-dom`, khung có menu theo quyền, chặn route theo quyền (trang "Không có quyền").
  - `ui/DataTable.tsx`: bảng dùng chung, phân trang Tất cả/50/20/10, sắp xếp, tìm, lọc.
  - `ui/Dialog.tsx`, `ui/styles.ts`; màn hình Tài khoản và 4 hộp thoại.
  - `apiRequest` nhận được 204.
  - Trang chủ chuyển sang `home/HomePage.tsx`.

### Kiểm tra đã chạy (17/10/2026, máy dev Windows 11, Node 24.18, chưa có `server/.env`)
| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build`, `npx tsc --noEmit` | PASS |
| `server/`: `npm test` | **PASS: 34 file, 616 test** (trước bước 2 có 482). Thêm: `userAdminServices` (22), `users.e2e` (40), 2 test ở `authServices`, quét tĩnh 10 file SQL mới |
| `server/`: `npm run lint` | PASS, vẫn chỉ 2 cảnh báo cũ trong `suggestDeliveries.ts` |
| `client/`: `npm run build`; gốc `npm test` | PASS |
| e2e `tests/e2e/users.e2e.test.ts` (40 test, HTTP thật, repository giả dùng chung kho với Guard) | PASS, gồm các ca: 401 ở 8 route; 403 khi thiếu từng quyền (trước khi kiểm body); `/roles` theo quyền "hoặc"; `/factories` FACTORY chỉ thấy NM gán; danh sách phân trang, sắp xếp, lọc, tìm, 7 kiểu tham số sai → 400; tạo 201, đăng nhập được bằng mật khẩu tạm; AC-01.05; trùng → 409; A7 khi tạo, sửa, gán NM, đặt lại MK, xóa; A6 khi khóa (401 ngay) và đổi vai trò (quyền mới ngay); tự khóa / tự đổi vai trò → 403; đặt lại MK → 204 rỗng, token cũ 401, MK cũ 401, MK mới 200; xóa có dữ liệu → 409 kèm chi tiết; Swagger đủ 6 đường dẫn |
| Đột biến, mỗi lần một chỗ rồi khôi phục: (1) bỏ kiểm `RequireAnyPermission`; (2) bỏ thu hồi token khi đặt lại MK; (3) bỏ A7 khi xóa; (4) cho tự đặt lại MK | Mỗi đột biến làm 1–3 test FAIL; đã khôi phục, 62/62 PASS |
| Trình duyệt, client 5173 → server tạm (controller, Guard, service thật, repository giả; file tạm đã xóa) | Đăng nhập xong vẫn ở `/users`. Tìm, sắp xếp, lọc, số dòng/trang gửi đúng query. Xóa tài khoản có dữ liệu → hộp thoại 409 có từng loại + nút "Khóa tài khoản" → khóa được. Đặt lại MK nhập lại không khớp → báo lỗi, **0 lần gọi API**. Tạo FACTORY không chọn NM → báo lỗi; chọn NM → tạo được. VIEWER: menu không có "Tài khoản", mở thẳng `/users` → "Không có quyền". Bề rộng 375px: trang không cuộn ngang (bảng cuộn trong khung). Nền tối đúng. Console chỉ có dòng 409 của ca thử xóa |
| `run-sql.ps1 -Step procedures` (xem trước) | `_types/IdList.sql` trước, sau đó 14 SP theo thư mục |

### Chốt chặn G1–G10 (bước 2)
| # | Trạng thái |
|---|---|
| G1 | PASS trên file (`sqlGuards` quét 10 file mới). Trên `sys.sql_modules`: `NOT_RUN` |
| G2 | PASS: không đổi schema, `baseline.json` giữ nguyên |
| G2a | PASS: SP chỉ INSERT nhật ký qua `usp_Audit_Write`; `usp_User_Delete` chỉ đếm (SELECT) `sys_Audit_Log` |
| G3 | PASS: SP chỉ trả dữ liệu thô (số đếm, dòng); nhãn và quyết định 409 ở service / domain |
| G4 | PASS: không sửa domain chép từ FE; domain mới `userDataUsage.ts` có test đáp án |
| G5 | PASS: Guard mặc định từ chối; `/factories` lọc theo phạm vi; A7; phạm vi lạ trong dòng CSDL → coi là ASSIGNED |
| G6 | PASS: không thêm chức năng ngoài đặc tả (không quên mật khẩu, không bắt đổi mật khẩu tạm) |
| G7 | PASS: SP chỉ THROW 50400/50404/50409; 409 của xóa có `details` |
| G8 | Phần tĩnh PASS (`tests/db/users.db.test.ts` dùng `withRollback`; ca lỗi chạy trong withRollback riêng). Phần chạy thật: `NOT_RUN` |
| G9 | Không áp dụng (không có ngày nghiệp vụ) |
| G10 | PASS trên file. Kiểm compat 150 trên DB: `NOT_RUN` |

### Chưa chạy (`NOT_RUN`)
- **9 SP mới và kiểu `dbo.IdList` chưa được SQL Server kiểm cú pháp lần nào.** Chờ chủ dự án duyệt `run-sql.ps1 -Step procedures -Execute` (lệnh ở `docs/operations/local-development.md` mục 5).
- `npm run test:db`: 4 file / 34 test báo `skipped`, trong đó `users.db.test.ts` có 13 test.
- Thao tác thật trên giao diện với DB. Ô chọn nhà máy cần `dim_Factory` có dữ liệu (bước 4).

### Giới hạn đã biết
- Xóa tài khoản đúng lúc có người khác vừa ghi dữ liệu tham chiếu tới tài khoản đó: `DELETE` vấp FK (547), trả 500 với thông báo chung, không để dữ liệu dở. Trường hợp rất hiếm.
- `GET /roles` chưa phân trang (bước 14 làm cùng màn hình Phân quyền). `GET /users` không lọc theo phạm vi nhà máy của người xem, vì đặc tả không yêu cầu và chỉ ADMIN có `user.view`.
- Thu hồi token khi đặt lại mật khẩu vẫn nằm trong bộ nhớ, như D10 của bước 1.

## 3d. Kết quả bước 3 — F02a (17/10/2026)

Plan, quyết định E1–E9, User Story, AC Given-When-Then, I-P-O, User Flow: plan TASK-B03 (đã xóa khỏi cây thư mục; đọc bản lưu bằng `git show 6efc713:docs/plans/TASK-B03-plan.md`).

### Quyết định chủ dự án chốt trong phiên
| # | Nội dung |
|---|---|
| E1 | Làm song song: chủ dự án tạo DB + chạy SP bước 1–2 + `test:db` trong lúc agent code bước 3; SP cũ lỗi thì sửa qua PR riêng; PR bước 3 merge sau khi `test:db` xanh |
| E2 | Phạm vi `ASSIGNED` thấy toàn bộ NL và NCC như bản FE (không gắn nhà máy); phạm vi chỉ áp vào Nhà máy và Cặp theo dõi |
| E3 | Ô lọc Category lấy từ API riêng `GET /materials/categories` |
| E4 | Thử giao diện bằng server tạm + repository giả (đã xóa), không thêm seed danh mục |

### Đã làm
- **SQL**: `usp_Material_List`, `usp_Material_ListCategories`, `usp_Supplier_List`, `usp_FactoryMaterial_List` (chỉ đọc, 2 tập kết quả như `usp_Factory_List`, sắp xếp bằng `CASE`, thoát ký tự `LIKE`); `usp_Factory_List` thêm cột sắp xếp `warehouseCode`, `plantType`, `isActive`.
- **Server, module `master-data`**: `CatalogRepository` (`ports.ts`), `SqlCatalogRepository`, 4 service, `MaterialsController`, `SuppliersController`, `FactoryMaterialsController`, `dto/catalog.dto.ts`. Cặp: `factoryId` ngoài phạm vi → 403, không truyền thì lọc theo NM gán.
- **Client**: `catalog/CatalogPage.tsx` (4 tab, tab giữ trên `?tab=`, trạng thái đang tải / trống "hãy nạp Master Data" / lỗi + "Thử lại"), `catalog/catalogApi.ts`; menu "Danh mục" theo `catalog.view`; route `/catalog`.
- **Sửa test cũ**: `users.e2e.test.ts` chỉ đăng ký `ListFactoriesService` (trước dùng cả `MASTER_DATA_SERVICES`, nay có thêm dịch vụ cần `CATALOG_REPOSITORY` nên Nest dừng tiến trình khi khởi tạo).

### Kiểm tra đã chạy (17/10/2026, máy dev Windows 11, Node 24.18, chưa có `server/.env`)
| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build`, `npx tsc --noEmit` | PASS |
| `server/`: `npm test` | **PASS: 37 file, 687 test** (trước bước 3: 616). Thêm `catalogServices` (10), `catalog.e2e` (32), quét tĩnh 4 file SQL mới |
| `server/`: `npm run lint` | PASS, vẫn chỉ 2 cảnh báo cũ trong `suggestDeliveries.ts` |
| `client/`: `npm run build`; gốc `npm test` | PASS |
| Đột biến: (1) bỏ 403 khi `factoryId` ngoài phạm vi; (2) bỏ lọc cặp theo NM gán | Mỗi đột biến làm 2 test FAIL; đã khôi phục, 42/42 PASS |
| Trình duyệt, client 5173 → server tạm (controller, Guard, service thật; repository giả; file tạm đã xóa) | 4 tab hiện đúng cột; NL: lọc Category, 10 dòng/trang, sắp xếp tên giảm dần, sang trang 2 gửi đúng query; số `1,000`; cặp: lọc "Đã tắt", tìm không khớp → "Không có dòng nào khớp bộ lọc". FACTORY (NM 2, 5): bảng cặp và ô lọc nhà máy chỉ có NM02, NM05. Vai trò không có `catalog.view`: không có menu, mở `/catalog` → "Không có quyền", không gọi API dữ liệu. Tắt server → thông báo lỗi + "Thử lại"; bật lại, bấm "Thử lại" → có dữ liệu. 375px không cuộn ngang trang; nền tối đúng |

### Chốt chặn G1–G10 (bước 3)
| # | Trạng thái |
|---|---|
| G1 | PASS trên file (`sqlGuards` quét 4 file mới). Trên `sys.sql_modules`: `NOT_RUN` |
| G2 | PASS: không đổi schema, `baseline.json` giữ nguyên |
| G2a | Không áp dụng (SP chỉ đọc) |
| G3 | PASS: SP chỉ trả dữ liệu thô; `LeadTimeDays` NULL giữ NULL |
| G4 | PASS: không sửa domain |
| G5 | PASS: Guard mặc định từ chối (401 ở 5 route); cặp, nhà máy lọc theo phạm vi; `factoryId` ngoài phạm vi → 403 |
| G6 | PASS: chỉ xem, không có route ghi (Swagger kiểm 4 đường dẫn chỉ có GET) |
| G7 | PASS: SP không THROW nghiệp vụ, không `RAISERROR` |
| G8 | Phần tĩnh PASS (`tests/db/catalog.db.test.ts` dùng `withRollback`, mã thử `ZZ…`). Chạy thật: `NOT_RUN` |
| G9 | Không áp dụng |
| G10 | PASS trên file. Compat 150 trên DB: `NOT_RUN` |

### Chưa chạy (`NOT_RUN`)
- 4 SP mới và thay đổi của `usp_Factory_List` chưa được SQL Server kiểm cú pháp. `npm run test:db`: 5 file / 40 test báo `skipped` (thêm `catalog.db.test.ts` 6 test).
- Giao diện với DB thật: danh mục rỗng tới bước 4.

### Giới hạn đã biết
- Sắp xếp chữ ở server tạm dùng so sánh của JavaScript; trên DB theo collation `Vietnamese_100_CI_AS_SC_UTF8`.
- `GET /materials/categories` không phân trang (ô chọn, vài chục giá trị).

## 3e. Dựng DB và `test:db` lần đầu (17/10/2026)

- Chủ dự án dựng `PremixTrack_V3` bằng SSMS (login quản trị), không dùng `run-sql.ps1`: schema (compat 150, `Vietnamese_100_CI_AS_SC_UTF8`, 24 bảng), login ứng dụng `premixtrack_v3_app` (EXECUTE + VIEW DEFINITION), seed, 18 SP + kiểu `IdList` (gộp tạm một file ngoài repo). Máy chủ: SQL Server 2022 CU25 trên Linux.
- Login test riêng `premixtrack_v3_test` (db_datareader, db_datawriter, EXECUTE, VIEW DEFINITION) thay cho `premix_user`, vì `premix_user` là login của dự án cũ (default database `PremixTrackDB`), không đổi mật khẩu.
- `npm run test:db` lần đầu: 38/40. Hai test fail do **test** nhạy collation tiếng Việt, không phải lỗi SP:
  - G1: `LIKE N'%Ã%'` dưới collation CI khớp cả chữ `ã` đúng ("đã") → báo nhầm 11 SP. So nhị phân: 0 SP hỏng. Kiểm thêm: chuỗi hỏng mẫu vẫn bị bắt (1), chuỗi đúng không (0).
  - "đủ 5 SP của bước 1": collation tiếng Việt xếp "Ch" sau "C" → `CreateInitialAdmin` đứng trước `ChangePassword`.
  - Sửa: thêm `COLLATE Latin1_General_BIN` vào 4 truy vấn tên SP / quét G1 (`auth`, `catalog`, `users`, `schema`), quét G1 thêm mẫu `Ä‘`. Sau sửa: **`test:db` 5 file / 40 test PASS**; `npm test` 687 PASS.
- Chốt chặn chạy thật trên DB: G1 (`sys.sql_modules`) PASS; G2 (so `baseline.json`) PASS; G8 (`withRollback`, login ứng dụng không đọc được `sys_User`) PASS; G10 (compat 150) PASS.
- Còn chưa làm trên DB thật: kiểm `/api/v1/health`, tạo ADMIN đầu tiên (`npm run create-admin`), thử giao diện.

## 3f. Kết quả bước 4 — F03a (17/10/2026)

Plan, quyết định F1–F14, User Story, AC Given-When-Then, I-P-O, User Flow: plan TASK-B04 (đã xóa khỏi cây thư mục; đọc bản lưu bằng `git show 6efc713:docs/plans/TASK-B04-plan.md`).

### Quyết định chủ dự án chốt trong phiên
| # | Nội dung |
|---|---|
| R1 | Đọc Excel bằng `xlsx` 0.20.3 tải từ CDN chính thức của SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, khóa `integrity` trong `package-lock.json`); không dùng bản 0.18.5 trên npm |
| Q-007 | (a) BR-31a áp đúng chữ cho NCC: NCC vắng trong file Master → ngưng dùng, kể cả NCC tự tạo từ PO Pending (xem lại ở bước 5) |
| F7 | Nạp Master cần quyền `import.run` **và** phạm vi nhà máy `ALL` (vai trò `ASSIGNED` → 403) |
| — | Lịch sử nạp để bước 5 theo E.3 |

### Đã làm
- **SQL**: 4 kiểu TVP `_types/Master{Plant,Item,PlantItem,Vendor}List.sql`; `import/usp_Import_MasterData.sql` (một transaction: khóa ứng dụng `sp_getapplock` chống nạp song song; mã kho đã thuộc nhà máy khác không có trong file → 50409; upsert dạng tập hợp 4 bảng, so khác biệt bằng `EXCEPT` + collation nhị phân; BR-31a ngưng dùng / bật lại; `sys_Import_Batch` MASTER; nhật ký `import.master`; trả số đếm thô); `import/usp_Import_FindByChecksum.sql`.
- **Server, module `import` (mới)**: `POST /api/v1/imports/master-data/preview` (200, không ghi), `POST /api/v1/imports/master-data` (201). 2 service, `services/master-data-analysis.ts` (đọc + kiểm dùng chung, kiểm phạm vi ALL), `ports.ts`, 2 repository; bộ đọc Excel và parser chép từ FE (`infrastructure/excel/read-workbook.ts`, `parsers/sheet-rows.ts`, `parsers/master-data.parser.ts`: chỉ đổi đường dẫn import, đã diff); lưu file gốc theo SHA-256. Domain dùng nguyên `masterData.ts`, `quantity.ts` (không sửa).
- **Dùng chung**: `common/http/xlsx-upload.ts` (multer trong bộ nhớ, 20 MB, đuôi .xlsx, chữ ký ZIP); cấu hình `IMPORT_RAW_DIR`.
- **Client**: menu "Nạp dữ liệu" (`import.view`); `imports/ImportPage.tsx`, `MasterDataTab.tsx` (cần `import.run`), `IssueTable.tsx` (bảng lỗi phân trang / sắp xếp / lọc sheet / tìm ở trình duyệt, F14); `apiRequest` gửi được `FormData`.
- **Test**: `masterDataParser.test.ts` chép FE nhưng thay file `master-data-mock.xlsx` bằng workbook ảo dựng trong code (`tests/support/masterDataWorkbook.ts`); `importMasterDataServices.test.ts` (18); `master-data-import.e2e.test.ts` (16); `tests/db/import.db.test.ts` (6).

### Kiểm tra đã chạy (17/10/2026, máy dev Windows 11, Node 24.18)
| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build`, `npx tsc --noEmit` | PASS |
| `server/`: `npm test` | **PASS: 40 file, 771 test** (trước bước 4: 687) |
| `server/`: `npm run lint` | PASS, vẫn chỉ 2 cảnh báo cũ trong `suggestDeliveries.ts` |
| `client/`: `npm run build`; gốc `npm test` | PASS |
| Đột biến: (1) bỏ kiểm phạm vi ALL; (2) bước ghi không chặn file lỗi; (3) bỏ kiểm chữ ký ZIP | Lần lượt 3, 3, 2 test FAIL; đã khôi phục, 34/34 PASS |
| Trình duyệt, client 5173 → server tạm (controller, Guard, service, bộ đọc Excel thật; repository giả; file tạm đã xóa) | File ảo có lỗi: 27 lỗi ở 21 dòng, nút Ghi khóa; bảng lỗi 10 dòng/trang → 3 trang, sắp xếp Dòng giảm dần, lọc sheet Plants → 2 dòng. File hợp lệ: Xem trước → Ghi → bảng số đếm; xem trước lại → báo "đã nạp lúc …". File `.exe` đổi đuôi → "Nội dung không phải file Excel .xlsx". VIEWER: không có menu, mở `/imports` → "Không có quyền", 0 lời gọi API nạp. Vai trò chỉ có `import.view`: thấy trang, không có nút nạp. 375px không cuộn ngang; nền tối đúng |

### Chốt chặn G1–G10 (bước 4)
| # | Trạng thái |
|---|---|
| G1 | PASS trên file (`sqlGuards` quét 6 file mới) và trên `sys.sql_modules` (`test:db` 18/10/2026) |
| G2 | PASS: không đổi bảng; kiểu TVP không nằm trong `sys.tables` nên không vào phép đếm baseline |
| G2a | PASS: chỉ INSERT nhật ký qua `usp_Audit_Write` |
| G3 | PASS: SP trả số đếm thô; "không đổi", làm tròn Bao (kg), SupplierType ở Service / domain |
| G4 | PASS: không sửa domain; parser, bộ đọc chép FE giống hệt trừ đường dẫn import |
| G5 | PASS: 401, 403 thiếu `import.run`, 403 phạm vi `ASSIGNED` (unit + e2e) |
| G6 | PASS: không ánh xạ cột, không nạp Vendor Items, không thêm chức năng ngoài đặc tả 5.3 |
| G7 | PASS: SP chỉ THROW 50400/50409; quá cỡ → 413 qua Exception Filter |
| G8 | PASS: `import.db.test.ts` chạy thật trong `withRollback` (18/10/2026) |
| G9 | PASS: ngày nạp lấy từ `AppClock.today()`, truyền vào SP |
| G10 | PASS trên file (`STRING_AGG`, `EXCEPT`, `sp_getapplock` đều có trước 2019) |

### Chưa chạy (`NOT_RUN`)
- ~~4 kiểu TVP, 2 SP, `test:db`~~: chủ dự án tạo bằng SSMS 18/10/2026; agent chạy `npm run test:db` (login test, mọi ghi hoàn tác): **PASS 6 file / 46 test**, gồm 6 test mới của `import.db.test.ts` (AC-03a.02 → .05, .08, Plants rỗng → 50400).
- Nạp file Master mẫu thật (AC-03.01: 6/26/14/72): chủ dự án kiểm tay sau khi chạy SP; file không vào repo.

### Giới hạn đã biết
- `sp_getapplock` dùng quyền mặc định của `public`; `test:db` chạy bằng login test nên chưa chứng minh với login ứng dụng — kiểm khi nạp thật trên giao diện.
- File gốc lưu trước khi gọi SP; SP lỗi thì còn file thừa (tên theo SHA-256, vô hại).

## 3g. TASK-TO — tra cứu Điều chuyển nội bộ (24–25/10/2026)

Plan và quyết định T1–T5: `docs/plans/TASK-TO-plan.md`. Nhánh `feat/b05-transfer`, PR #8 vào `dev`.

- **Đã làm:** 2 SP `usp_Transfer_List`, `usp_Transfer_GetByNumber`; migration 001 (`cfg_System.TransitAlertDays`) và 002 (quyền `transfer.view`); domain `transferStatus.ts` (BR-43, BR-44); module `transfer` (2 service, controller, DTO); giao diện danh sách, chi tiết, route và menu; BR-42 → BR-47 vào `docs/domain/business-rules.md`.
- **Chốt 25/10/2026:** BR-47 (chỉ dùng Shipped và Received, không hao hụt, Posted bỏ qua, màn hình bỏ cột Posted, thêm cột "Kg nhận"); BR-20a sửa theo `ReceivedQtyKg` (Q-015).
- **Kiểm tra:** `npm test` 859/859, build server và client qua; `npm run test:db` **PASS 62/62** (chủ dự án áp migration 001, 002 và 2 SP lên `PremixTrack_V3`; dựng lại bảng `cfg_System` đúng thứ tự cột; xóa `sysdiagrams` do SSMS tạo). Kiểm tay bằng dữ liệu mẫu `docs/MOCK_DT`: API 4 vai trò (ADMIN, PLANNER, VIEWER 54 dòng; FACTORY gán BD 21 dòng; ngoài phạm vi 403), giao diện FACTORY (danh sách, chi tiết).
- **NOT_RUN:** giao diện với PLANNER, VIEWER; TO đi đường từ 7 ngày trở lên (dữ liệu mẫu không có).
- **Dữ liệu demo trong `PremixTrack_V3`** (môi trường test của dự án): Master mẫu (6 nhà máy, 26 nguyên liệu, 14 NCC, 72 cặp); 54 dòng TO ngày 22/10 nạp trực tiếp (V3 chưa có bộ nạp TO; ngày chốt lưu lệch một ngày do múi giờ của script nạp một lần, không phải lỗi sản phẩm); tài khoản `demo_planner`, `demo_factory` (gán BD), `demo_viewer`.
- **Chưa làm:** liên kết sang màn hình Vị thế (V3 chưa có); bộ nạp 5 file ngày chốt.

## 3h. BR-48 — "Dữ liệu cũ" (25/10/2026)

Plan: `docs/plans/TASK-B06-plan.md`. Nhánh `feat/b06-du-lieu-cu` từ `dev`. Quy tắc ở `docs/domain/business-rules.md` (BR-48, chốt Q-014: có báo, N = 2).

- **Đã làm:** SP `usp_DataFreshness_Get` (chỉ trả ngày chốt mới nhất của bộ 5 file và `StaleDataDays`); domain `data-freshness/domain/dataFreshness.ts` (`evaluateDataFreshness`: báo khi hôm nay − ngày chốt > N); module `data-freshness` (`GET /api/v1/data-freshness`, quyền `dashboard.view` hoặc `position.view`); client `StaleDataBanner`, đặt tạm ở Trang chủ; test thuần, e2e và `test:db`.
- **Kiểm tra:** `npm test` 893/893, build server và client qua; `test:db` PASS 65/65 (chủ dự án áp SP và chạy, 25/10/2026); kiểm tay với dữ liệu demo (ngày chốt 21/10, hôm nay 25/10): API 4 vai trò báo cũ (chênh 4 ngày), giao diện VIEWER hiện thanh cảnh báo.
- **NOT_RUN:** thanh ở trạng thái "dữ liệu mới" (chỉ có test thuần và e2e).
- **Quyết định trong task:** chưa nạp lần nào → `hasData = false`, không báo (Bảng điều khiển có trạng thái trống riêng, FEATURE-05); ngày chốt ở tương lai → không báo; Master và Forecast không tính vào ngày chốt (cùng BR-38).
- **Chưa làm (đúng phạm vi):** thanh nằm ở Bảng điều khiển và bảng Vị thế khi hai màn hình đó có (các bước sau); chưa có màn hình sửa `StaleDataDays` (giá trị đổi qua CSDL).

## 3i. Rà quy trình theo PDF "6 bước" và `USER-STORIES.md` (25/10/2026, PR #14)

Chỉ tài liệu, không code. Chủ dự án chốt Q1 → Q16 theo đề xuất (ghi ở `docs/open-questions.md` Q-016).

- **Đã làm:** `docs/chuyen-giao/USER-STORIES.md` 1.1 (26 story, mã AC `AC-<US>-<n>`, bảng truy vết); đặc tả 1.3 (mục 1.1 đánh giá khả thi, 3.3b ma trận quyền mới, luồng 6.7 → 6.9, bước 5a ở E.3); BR-26c, BR-52, BR-53; `roles-permissions.md` (ma trận 29 mã: ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6).
- **Chưa làm (cố ý):** seed, code và test của ma trận mới. Làm ở **bước 5a** (task riêng, trước F04 và F05): ADMIN tách nghiệp vụ (đổi A4, test "ADMIN đủ quyền"), FACTORY thêm `delivery-plan.edit` và `demand-override.edit`, PLANNER thêm `factory-material.edit`, mã `audit.view`, cảnh báo hai bước BR-52; cần migration cho DB đã có (59 dòng quyền hiện tại).
- **Hoãn:** việc đăng nhập Hybrid (Q-012) sau bước 5a (Q16).
- **Kế tiếp:** làm đúng quy trình 6 bước trước khi code tiếp: xem mục 3j (WP0 → WP8, 26/10/2026).
- **Còn mở:** Q-017 (tỷ lệ hàng bị khóa), Q-018 (chi tiết ma trận ADMIN), Q-019 (số liệu khả thi: thời gian nạp tối đa, người dùng đồng thời).

## 3j. Quy trình 6 bước WP0 → WP8 (26/10/2026, PR #17 → #25)

Chỉ tài liệu, không code, không ghi SQL Server. Plan: `docs/plans/TASK-QUY-TRINH-6-BUOC-plan.md`. Nghiệm thu: `docs/nghiem-thu-6-buoc.md`.

| Gói | PR | Kết quả |
|---|---|---|
| WP0 | #17 | Chốt Q-017 (không đưa tỷ lệ khóa), Q-018 (duyệt ma trận), Q-019 (nạp ≤ 60 giây, 10 người), Q-020 mới (thiếu `transfer.view`), Q-021 (D1 → D4, C, D) |
| WP1 | #18 | Đặc tả 1.1 và mục 13 ghi số Q-019 |
| WP2 | #19 | Actor Secondary gắn story, quyền; thêm `transfer.view` vào ma trận; Q-018 CONFIRMED |
| WP3 | #20 | `docs/chuyen-giao/TRUY-VET-AC.md` (95 AC: 23 test thật, 15 test domain, 57 chưa); BR-49 → BR-51 mặc định CONFIRMED |
| WP4 | #21 | `docs/flows/USER-FLOWS.md`: 8 flow mới (UF-06 → UF-13), 9 sơ đồ qua `mermaid.parse` |
| WP5 | #22 | `docs/modules/`: 11 Gói module, bảng phụ thuộc không vòng |
| WP6 | #23 | `docs/SRS.md` (chỉ mục), `docs/modules/PROMPT-MAU.md` |
| WP7 | #24 | Điều kiện sẵn sàng code (`AGENTS.md`, `docs/modules/SAN-SANG-CODE.md`), sửa skill `implement-feature`, `verify-change` |
| WP8 | #25 | Nghiệm thu, bảng truy vết story → AC → flow → module → SP → test |

- **Đã duyệt 26/10/2026 (Q-022):** 11 Gói module, SRS, flow, bảng truy vết; tên `confirmDeactivate` và khóa JSON nhật ký (BR-52, BR-53).
- **Còn chờ chủ dự án:** ~~thời gian dự phòng debug (Q-019)~~ (chốt 28/10/2026, xem mục 3x); Q-003 (trước bước 10), Q-004 (trước bước 5); hỏi giảng viên về lưới không phân trang (câu soạn sẵn ở `docs/chuyen-giao/CAU-HOI-GUI-GIANG-VIEN.md`).
- **`NOT_RUN`:** xem đồ họa Mermaid và kiểm cú pháp 5 sơ đồ cũ ở đặc tả mục 6; đo thật 20 giây và 10 người đồng thời.
- **Kế tiếp (sau khi duyệt):** bước 5a, rồi F03b, F04a, F05, F06, F08, F02b, F04b, F07 (chờ Q-003), F04c, F01c, F08b (mục 6 của nghiệm thu).

## 3k. Bước 5a — ma trận quyền mới (26/10/2026, nhánh `feat/b07-ma-tran-quyen`)

Đổi quyền theo đặc tả 3.3b (Q2, Q3, Q4, Q7). Không API mới, không màn hình.

- **Đã làm:** seed `02_sys_Role.sql` 59 → 54 dòng (ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6); migration `003_permission_matrix_5a.sql` cho DB đã dựng (xóa đúng 9 dòng nghiệp vụ của ADMIN, thêm 4 dòng; chạy lại được); `permissions.ts` thêm `audit.view` (29 mã), `ADMIN_PERMISSIONS` (bộ 20 mã cố định) và `resolvePermissions` trả bộ này cho ADMIN, bỏ qua dòng CSDL (A4 mới); đáp án `seedRoles.ts` đổi theo; test "ADMIN đủ quyền" ở 4 file đổi thành bộ 20 mã (tên chứa `AC-ADM-04.4`); test mới `unit/permissionMatrix.test.ts` so ma trận ở `roles-permissions.md`, seed, migration và đáp án; ca `AC-ADM-04.4` ADMIN nạp Master → 403.
- **Tài liệu:** `roles-permissions.md` (bỏ ghi chú "seed cũ"), đặc tả 3.3 và 3.3b, `M01-auth.md`, `TRUY-VET-AC.md`, `local-development.md` mục 11. BR-26c đã được sửa từ trước (PLANNER, FACTORY nhà máy được gán); BR-52 (`confirmDeactivate`, thiếu → 409) và BR-53 (khóa JSON nhật ký) đã chốt, phần API thuộc F02b, F06, F04b, F07, F01c, không làm ở 5a. Client không có danh mục quyền (`can()` chỉ so chuỗi từ `/auth/me`) nên không đổi.
- **Kiểm tra:** `npm test` (server) 909/909; build server và client qua; lint không lỗi mới.
- **Sau migration (chủ dự án chạy 002, 003, 26/10/2026):** `npm run test:db` PASS 65/65. Kiểm tay giao diện (khung trình duyệt tích hợp, tài khoản `admin`, `demo_planner`, `demo_factory`, `demo_viewer`; mật khẩu test đặt lại qua API `PUT /users/:id/password`): `/auth/me` trả ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6 quyền; ADMIN thấy menu Nạp dữ liệu nhưng chỉ báo "chỉ có quyền xem lịch sử nạp", không có form nạp; PLANNER có form (Xem trước, Ghi); FACTORY và VIEWER không có menu Nạp dữ liệu, vào thẳng `/imports` báo "Không có quyền".
- **Playwright MCP đã chạy (26/10/2026, sau merge):** `.mcp.json` cục bộ (Chrome thật, `--isolated`); đăng nhập 4 vai trò qua form, số quyền 20/18/10/6, menu và trang `/imports` đúng ma trận.
- **`NOT_RUN`:** giao diện bật/tắt theo dõi cặp, sửa kế hoạch giao, sửa nhu cầu (chưa có màn hình, F02b, F06, F07).


## 3m. Bước 5 — F03b: bộ 5 file ngày chốt, Forecast, lịch sử nạp (26/10/2026, nhánh `feat/b08-nap-ngay-chot`)

Gói module `docs/modules/M03-import.md`; story US-SUP-03, US-SUP-04, US-SUP-08 (9 AC). Q-004 chưa chốt: làm theo phương án (a), mọi cảnh báo kiểm chéo BR-15d là `WARNING` như bản FE (một hằng `QUALITY_SEVERITY`, đổi mức sau chỉ sửa một chỗ).

- **SQL (chỉ soạn, CHƯA chạy lên SQL Server):** 9 kiểu TVP `database/procedures/_types/Import*List.sql`; 15 SP ở `database/procedures/import/`: ghi `CreateBatch`, `OnHand`, `Movement`, `PoPending`, `PoReceipt`, `Transfer`, `Forecast`, `WriteQualityIssues`; đọc `GetReference`, `LookupReceipts`, `GetLatest`, `GetPreviousMovement`, `GetReceiptsBetween`, `ListBatches`, `ListIssues`. Không đổi schema (bảng, cột, ràng buộc giữ nguyên): không cần migration, ERD, baseline. SP trả số đếm thô; công thức (nạp bù, kiểm chéo, làm tròn) ở domain.
- **Server:** controller `daily-set-import`, `forecast-import`, `import-history`; service `DailySetAnalyzer`, `PreviewDailySetService`, `ImportDailySetService`, `ForecastAnalyzer`, `Preview/ImportForecastService`, `ListImportBatchesService`, `GetImportBatchService`, `daily-set-quality.ts` (BR-15d), `backfill.ts` (BR-38); repository `SqlImportUnitOfWork` (một transaction), `SqlImportLookupRepository`, `SqlImportHistoryRepository`; 6 parser Excel chép từ FE (chỉ đổi import) + `XlsxImportFileReader`; domain `importChanges.ts` (`isBackfill`, `joinNotes` chép từ FE, bỏ phần quyết định thêm NL / cặp vì BR-21 của V3 là lỗi dòng).
- **API:** `POST /imports/daily-set/preview` (200), `POST /imports/daily-set` (201; 400; 409 nạp bù thiếu `confirmBackfill`), `POST /imports/forecast/preview`, `POST /imports/forecast`, `GET /imports`, `GET /imports/:batch` (phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm). Quyền `import.run` (phạm vi ALL) và `import.view`.
- **Giao diện:** màn hình "Nạp dữ liệu" có 4 tab: Bộ ngày chốt, Forecast, Master Data, Lịch sử nạp (bảng lỗi và lịch sử dùng DataTable; panel cảnh báo của một lần nạp).
- **Quyết định trong task:** (1) xem trước thiếu file trả 200 + `canCommit=false` + `setErrors` (như xem trước Master khi thiếu cột), ghi trả 400; M03 ghi "400 thiếu file, cột" ở dòng xem trước: **chờ chủ dự án xác nhận cách hiểu**; (2) tra cứu mã không lọc `IsActive` (như FE; mã ngưng dùng vẫn nhận ở file giao dịch, cặp ngưng dùng không bị cảnh báo ngoài Plant Items): chờ xác nhận nếu muốn khác; (3) "ngày chốt mới nhất" của BR-38 lấy theo `sys_Import_Batch` (cùng `usp_DataFreshness_Get`), không theo bảng dữ liệu như AG7 của FE (lần nạp bị hoàn tác không để lại dòng nào nên hai cách cho cùng kết quả); (4) bộ 5 file ghi audit `import.daily-set` (khóa = ngày chốt) và Forecast `import.forecast` (khóa = lần nạp) trong cùng transaction với dữ liệu.
- **Lỗi bắt được nhờ test hợp đồng SQL ↔ code:** `table.columns.add` của `mssql` ghi tên cột vào chính đối tượng kiểu truyền vào; dùng chung một hằng `sql.Decimal` cho nhiều cột làm mọi cột mang tên cột cuối → đã đổi sang hàm `kg()` tạo kiểu mới cho từng cột (`repositories/tvp.ts`).
- **Kiểm tra đã chạy (26/10/2026, máy dev Windows 11, Node 24):** `server/`: `npm test` **PASS 57 file / 1250 test** (trước bước này 909); `npx tsc --noEmit`, `npm run build` PASS; `npm run lint` không lỗi mới (còn 2 cảnh báo cũ `suggestDeliveries.ts`); `client/`: `npm run build` PASS. Giao diện kiểm bằng Playwright MCP trên client 5173 với API tạm (controller, Guard, service, bộ đọc Excel thật; repository giả): xem trước 4 file → nêu thiếu file TO, nút Ghi khóa; đủ 5 file → Ghi → bảng 5 lần nạp #500 → #504; tab Lịch sử 23 dòng, 2 trang, mở cảnh báo lần nạp #23; Forecast file có mã NL lạ → bảng lỗi. Server tạm và file tạm đã xóa.
- **`test:db` (chủ dự án chạy 26/10/2026, sau khi chạy script SP lên `PremixTrack_V3`): PASS 9 file / 77 test**, gồm 12 ca mới của `tests/db/importDailySet.db.test.ts` (một transaction 5 file, nạp lại không nhân đôi, hoàn tác khi lỗi giữa chừng, TO Shipped → Received, Forecast thay đúng version, lịch sử và cảnh báo). Kiểm DB bằng login chỉ đọc: đủ 15 SP `usp_Import_*` mới + 2 SP cũ, đủ 9 kiểu TVP, G1 trên `sys.sql_modules` 0 SP hỏng chữ. Kiểm tra tĩnh `unit/importSqlContract.test.ts` (tên SP, tên tham số, cột TVP khớp file SQL) PASS; (b) execution plan của SP lớn (`usp_Import_ListBatches`, `usp_Import_GetReceiptsBetween`): chờ chủ dự án duyệt chạy, chưa có số đo nên chưa thêm chỉ mục (quy tắc "đo trước khi tối ưu"); (c) đo thời gian nạp ≤ 60 giây (Q-019): chưa có bộ file thật; (d) nạp bù (tick xác nhận) trên giao diện: chỉ kiểm bằng test e2e, chưa bấm tay; (e) tab Lịch sử với ADMIN (chỉ có `import.view`): kiểm bằng e2e, chưa mở giao diện.
- **Chủ dự án chốt 26/10/2026 "giữ như FE":** xem trước thiếu file trả 200 + `canCommit=false` (ghi trả 400); tra mã không lọc `IsActive`.
- **Q-019 (thời gian nạp):** chủ dự án chốt 26/10/2026 lấy mục tiêu **≤ 20 giây** cho một bộ 5 file (chặt hơn 60 giây trước đó). Số đo: phân tích 12 bộ mock mất 50–150 ms/bộ; nạp thật từng bộ qua giao diện xong trong vài giây (các lần nạp của một bộ cùng giây theo `ImportedAt`). Chưa có số đo bấm giờ trọn vòng; ghi thêm khi đo.
- **Lỗi múi giờ tìm ra khi nạp thật (sửa ở nhánh `fix/b08-utc-ngay`):** TypeORM tự đặt `useUTC = false` cho pool, nên cột `DATE` trả về 17:00 UTC của ngày hôm trước (máy UTC+7) và `toISOString()` ra lệch một ngày; `DATETIME2` (UTC) lệch 7 giờ. Hậu quả: ngày chốt liền trước lệch một ngày làm 18 cảnh báo `POR_EQ_RECEIVE` sai ở 4 bộ nạp (dữ liệu nạp đúng, chỉ cảnh báo và hiển thị ngày sai). Dữ liệu mock 12 ngày nhất quán (đối chiếu bằng SELECT: Receive theo ngày = tổng POR, 0 lệch). Sửa gốc: `options.useUTC: true` ở `database.module.ts`; test `unit/databaseUtc.test.ts`. `test:db` không bắt được vì dùng kết nối riêng (mặc định `useUTC = true`). Muốn xóa cảnh báo sai: nạp lại các ngày 20 → 23/10 (thay dữ liệu, tạo lần nạp mới).

## 3n. Bước 6 — F04a: bảng vị thế, chi tiết cặp (26/10/2026, nhánh `feat/b09-vi-the`)

Gói module `docs/modules/M04-position.md`; story US-POS-01, US-VIE-02 (7 AC), thanh BR-48 của US-POS-02 gắn vào màn hình này. Chỉ đọc: không sửa nhu cầu, khóa, kế hoạch giao (F04b ở bước 12, F04c ở bước 13).

- **SQL (chỉ soạn, CHƯA chạy lên SQL Server):** `database/procedures/position/usp_Position_LoadSnapshot.sql` (11 tập kết quả thô, lọc theo nhà máy, NL và `@OnlyUserID` cho phạm vi ASSIGNED) và `usp_Position_ListSnapshotDates.sql`. SP không tính DOI, mức, tồn khả dụng (G3); không đổi schema nên không có migration, ERD, baseline. Hai tập NCC gần nhất và kế hoạch giao sau C đã có sẵn trong SP cho bước 13 để bước đó không phải đổi SP lần nữa.
- **Server (module `position`):** `ports.ts`, `SqlPositionRepository` (ghép 11 tập theo cặp), 3 service (`ListPositionService`, `GetPositionDetailService`, `ListSnapshotDatesService`) dùng chung `position-row.ts` (cộng các dòng thô rồi gọi `calculatePosition`; không viết lại domain), `position-query.ts` (lọc, tìm, sắp xếp sau khi tính), `PositionController`, DTO, Swagger. API: `GET /position`, `GET /position/detail`, `GET /position/snapshot-dates`; quyền `position.view`; nhà máy ngoài phạm vi → 403, ngày chưa nạp → 404.
- **Giao diện:** menu "Vị thế" (`position.view`), `/position` (DataTable, bộ lọc, ô chọn ngày chốt, trạng thái trống có liên kết sang Nạp dữ liệu cho người có `import.run`, thanh dữ liệu cũ), `/position/detail` (thành phần tính, ngưỡng, PO FIFO có tuổi và tô đỏ dòng trễ, TO đi đường, lệnh khóa, phiếu nhận sau C).
- **Quyết định trong task:** (1) chi tiết cặp là trang riêng có liên kết, không phải hộp thoại; (2) sắp xếp mặc định theo mức nặng trước (CRITICAL → WARNING → OVERSTOCK → BALANCED → NO_DEMAND), giá trị rỗng (DOI, ngày hết hàng) luôn xếp cuối; (3) cộng khóa, TO, phiếu nhận ở service (`position-row.ts`) vì SP trả từng dòng để chi tiết cặp dùng chung một SP; (4) `snapshot-dates` lấy từ `fact_Inventory_SOH`, mọi người đã đăng nhập xem được.
- **Kiểm tra đã chạy (26/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS 61 file / 1324 test (trước bước này 1250), `npm run build`, `npx tsc --noEmit` PASS, `npm run lint` không cảnh báo mới (còn 2 cảnh báo cũ `suggestDeliveries.ts`); `client/`: `npm run build` PASS. Test mới: `unit/positionServices.test.ts`, `unit/positionSqlContract.test.ts`, `e2e/position.e2e.test.ts`, `db/position.db.test.ts`.
- **Kiểm chỉ đọc trên dữ liệu demo thật:** chạy thân `usp_Position_LoadSnapshot` như một batch SELECT (biến bảng thay bảng tạm) bằng login chỉ đọc, ngày chốt 23/10/2026: 11 tập, **72 cặp**, ~330 ms; qua `calculatePosition`: 30 Nguy cấp, 18 Cảnh báo, 18 Cân đối, 6 Không nhu cầu; mọi cặp có cờ "Thiếu dự báo" (DB demo chưa nạp Forecast). Một ca tính tay: BD/3300350, MTD 767 kg, 5 ngày chạy máy → 153,4 kg/ngày, SOH 1.038 → DOI 6,8: khớp.
- **Giao diện (Playwright MCP, ảnh ở `docs/playwright-mcp/kq-vithe-*.png`):** máy chủ API tạm (Guard, service, domain thật; repository đọc bản kết xuất dữ liệu demo thật; người dùng giả; **chèn thêm 1 lệnh khóa, 1 phiếu nhận sau C, 1 PO cũ 5 tháng, 1 số sửa tay cho cặp BD/2300138 để kiểm khung chi tiết**; file tạm đã xóa). ADMIN: 72 dòng, 4 trang, chi tiết đủ mục, PO cũ tô đỏ "Trễ hạn nhận"; FACTORY (gán BD): chỉ 12 dòng BD; VIEWER: lọc Cảnh báo ra 18 dòng, 5 nhà máy, không có nút ghi; PLANNER: sắp xếp DOI giảm dần, 10 dòng/trang, 8 trang; trạng thái trống (chưa nạp): hướng dẫn và liên kết "nạp bộ ngày chốt"; 375px không cuộn ngang. Ô lọc Nhà máy trống vì máy chủ tạm không có `GET /factories` (không phải lỗi sản phẩm).
- **`test:db` (chủ dự án chạy 26/10/2026 sau khi chạy script SP): PASS 10 file / 84 ca**, gồm 7 ca `position.db.test.ts`; kiểm DB bằng login chỉ đọc: 2 SP có trên DB, G1 trên `sys.sql_modules` 0 SP hỏng chữ.
- **`NOT_RUN`:** (b) execution plan của `usp_Position_LoadSnapshot`: chờ chủ dự án duyệt chạy (lệnh ở `docs/operations/local-development.md` mục 12), chưa có số đo nên chưa thêm chỉ mục; (c) dự phóng 28 ngày trong AC-POS-01.3 (bước 13); (d) API ghi trả 403 cho VIEWER (AC-VIE-02.2): chưa có route ghi; (e) giao diện với API và DB thật (SP chưa có trên DB); (f) cờ BR-49 → BR-51, PO trễ đã có ở domain nhưng cờ BR-49 → BR-51 là bước 12.

## 3o. Bước 7 — F05: Bảng điều khiển (26/10/2026, nhánh `feat/b10-bang-dieu-khien`)

Gói module `docs/modules/M05-dashboard.md`; story US-VIE-01 (AC-VIE-01.1 → .4). Chỉ đọc, không tính lại DOI hay mức (BR-10, G3). **Không có SP mới, không đổi schema** (`usp_Import_GetLatest` đã có từ F03b), nên không cần chủ dự án chạy script SQL.

- **Server (module `dashboard`):** `ports.ts`, `SqlDashboardRepository` (chỉ gọi `usp_Import_GetLatest`), `GetDashboardSummaryService`, `DashboardController`, DTO, Swagger. `GET /dashboard/summary` (snapshotDate, factoryId, category, materialGroup), quyền `dashboard.view`, nhà máy ngoài phạm vi → 403, ngày chỉ định chưa nạp → 404, chưa nạp lần nào → 200 với `hasData = false`. Domain `summarizeByLevel.ts` giữ nguyên (không sửa công thức), nay có test đáp án tính tay.
- **Quyết định trong task:** (1) tách `LoadPositionRowsService` ra khỏi `ListPositionService` (module `position`, xuất ra cho `dashboard`): bảng vị thế và Bảng điều khiển cùng một đường tính nên tổng các ô mức luôn bằng số dòng bảng vị thế (AC-VIE-01.3), không có hai bản công thức; hành vi `GET /position` không đổi; (2) chưa nạp lần nào trả 200 `hasData = false` thay vì 404 để giao diện hiện trạng thái trống có hướng dẫn; (3) tên tham số `materialGroup` giống `GET /position` (M05 ghi "group"); (4) Bảng điều khiển là trang chủ (`/`) của người có `dashboard.view`; trang thông tin tài khoản cũ chuyển sang `/home` ("Tài khoản của tôi"), thanh dữ liệu cũ (BR-48) chuyển từ trang đó sang Bảng điều khiển; (5) bấm ô mức → `/position?level=…&factoryId&category&materialGroup&snapshotDate`, bấm ô cặp → `/position/detail`; `PositionPage` đọc bộ lọc ban đầu từ URL; (6) ma trận chưa phân trang vì là ma trận tổng quan (M05 mục 6), cuộn ngang bên trong khung của nó.
- **Kiểm tra đã chạy (26/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS 64 file / 1358 test (bước 6 ghi 61 file / 1324 test), `npx tsc --noEmit`, `npm run build` PASS, `npm run lint` 2 cảnh báo cũ (`suggestDeliveries.ts`); `client/`: `npm run build` PASS. Test mới: `unit/dashboardDomain.test.ts`, `unit/dashboardService.test.ts`, `e2e/dashboard.e2e.test.ts`; `unit/positionServices.test.ts` chỉnh hàm dựng service theo tách `LoadPositionRowsService`.
- **Giao diện (Playwright MCP, API thật + DB `PremixTrack_V3` thật, ảnh `docs/playwright-mcp/kq-dashboard-*.png`):** ngày chốt 23/10/2026. ADMIN, PLANNER, VIEWER: 30 Nguy cấp, 18 Cảnh báo, 18 Cân đối, 0 Tồn dư, 6 Không nhu cầu = 72 cặp, ma trận 6 nhà máy, 72 ô, tồn bị khóa 0 cặp · 0 kg, 72 cặp có cờ (Thiếu dự báo 72, Thiếu SOH 1, Ít ngày chạy máy 3), 6 loại file có lần nạp gần nhất; khớp số bảng Vị thế bước 6. FACTORY (gán BD): chỉ cột BD, 12 cặp (7 + 0 + 4 + 0 + 1), không có menu Nạp dữ liệu. VIEWER: không có nút nào trong màn hình; `POST /dashboard/summary` → 404, `POST /users` → 403, không token → 401, ngày chưa nạp → 404. Bấm ô "Nguy cấp" (Nhóm Premix) → Vị thế đã lọc Premix + Cảnh báo: 14 dòng = ô Cảnh báo 14 của Bảng điều khiển cùng bộ lọc; bấm ô cặp → chi tiết cặp đúng cặp. 375px: trang không cuộn ngang (ma trận cuộn trong khung). Lưu ý: tải lại trang (F5) mất token nên phải đăng nhập lại (thiết kế của bước 1).
- **`NOT_RUN`:** (a) trạng thái trống ở giao diện (DB demo đã có dữ liệu; phần service có test), thanh dữ liệu cũ trên Bảng điều khiển (ngày chốt cách hôm nay 2 ngày, chưa vượt ngưỡng; thanh đã có test ở bước BR-48) và chế độ nền tối; (b) API ghi trả 403: module không có route ghi nên gọi ghi trả 404 (đã test); (c) cờ BR-49 → BR-51: bước 12, ma trận chỉ hiện cờ đã có.

## 3p. Bước 8 — F06: tồn bị khóa (26/10/2026, nhánh `feat/b11-ton-bi-khoa`)

Gói module `docs/modules/M06-blocks.md`; story US-LOC-02, phần khóa của US-VIE-03 (7 AC). Domain `blockRules.ts` giữ nguyên (không sửa, G4).

- **SQL (chỉ soạn, CHƯA chạy lên SQL Server):** `database/procedures/block/`: `usp_Block_List` (lọc, tìm, sắp xếp CASE, phân trang, `@OnlyUserID`), `usp_Block_Create` (kiểm BR-28a rồi ghi lệnh + nhật ký trong một transaction, `UPDLOCK, HOLDLOCK` trên dòng cặp và các lệnh của cặp), `usp_Block_Release` (khóa dòng; 404, 409, 400). Nhật ký `{"old":…,"new":…}` theo BR-53. Không đổi schema.
- **Server (module `blocks`):** `ports.ts`, `SqlBlockRepository`, `ListBlocksService`, `CreateBlockService`, `ReleaseBlockService`, `BlocksController`, DTO, Swagger. Quyền `block.view`, `block.create`, `block.release`; nhà máy ngoài phạm vi → 403.
- **Giao diện:** menu "Tồn bị khóa", `BlocksPage` (DataTable, lọc nhà máy và trạng thái), `CreateBlockDialog`, `ReleaseBlockDialog`; nút theo quyền; lỗi 400 / 403 / 409 hiện nguyên văn.
- **Quyết định trong task:** (1) BR-28a kiểm trong SP (đặc tả E.2) nên số kg tối đa nằm trong câu thông báo 400, không có trường riêng; phép trừ có ở cả SP lẫn `exceedsStock`, test đối chiếu; (2) `GET /blocks` không nhận `snapshotDate` (M06 ghi dự kiến): trạng thái chỉ từ `EndDate`; (3) `POST …/release` nhận thêm `note` (AC-LOC-02.2 nói "ghi chú") chỉ ghi vào nhật ký vì schema không có cột; (4) "ngày chốt mới nhất" của BR-28a = ngày lớn nhất có dòng On Hand; (5) khả dụng, DOI, mức đổi nhờ `usp_Position_LoadSnapshot` đã đọc lệnh khóa theo BR-04 (không sửa F04a, F05).
- **Kiểm tra đã chạy (26/10/2026):** `server/`: `npm test` PASS 67 file / 1435 test (trước bước này 64 file / 1358); `npm run build`, `npx tsc --noEmit` PASS; `npm run lint` 2 cảnh báo cũ; `client/`: `npm run build` PASS. Test mới: `e2e/blocks.e2e.test.ts` (24), `unit/blockServices.test.ts` (12), `unit/blockSqlContract.test.ts` (20), `db/blocks.db.test.ts` (17).
- **`test:db` (chủ dự án chạy 3 SP, agent chạy 26/10/2026): PASS 11 file / 101 ca**, gồm 17 ca `blocks.db.test.ts`. Lỗi tìm ra khi chạy lần đầu (6 ca đỏ) nằm ở test, không ở SP: SP ném lỗi thì CATCH ROLLBACK cả transaction bao ngoài của test, nên mỗi ca lỗi phải là thao tác cuối của một `withRollback` riêng (đã sửa).
- **Giao diện (Playwright MCP, API thật + DB `PremixTrack_V3` thật, ảnh `docs/playwright-mcp/kq-khoa-*.png`):** PLANNER: danh sách trống → Khóa hàng BD/3300350 (SOH 1.038 kg) 5.000 kg → 400 "Tối đa còn khóa được: 1038 kg"; khóa 400 kg → Vị thế BD/3300350: khả dụng 638, DOI 6,8 → 4,2 (khớp 638 / 153,4 kg/ngày); Mở khóa (ngày kết thúc 23/10, ghi chú) → trạng thái Đã mở, Vị thế về 1.038 / DOI 6,8. VIEWER: thấy danh sách, không có nút nào; POST /blocks và release → 403, không token → 401. FACTORY (gán BD): ô nhà máy chỉ BD; khóa hoặc lọc nhà máy khác → 403. ADMIN: xem được, không có nút Khóa hàng, Mở khóa. 375px: không cuộn ngang (bảng cuộn trong khung). **Kiểm tay có ghi thật:** 1 lệnh khóa 400 kg BD/3300350 (ngày 23/10/2026) đã tạo rồi mở khóa ngay; lệnh còn trong bảng ở trạng thái Đã mở (không có thao tác xóa), không còn lệnh đang khóa; 2 dòng nhật ký `block.create`, `block.release`.
- **Kiểm bổ sung (26/10/2026, chủ dự án yêu cầu):** nền tối (emulate `prefers-color-scheme: dark`, ảnh `kq-khoa-nen-toi-*.png`): danh sách, form Khóa hàng, hộp thoại Mở khóa đọc rõ, đạt. Ô "Tồn bị khóa" của Bảng điều khiển: 0 cặp · 0 kg khi không có lệnh đang khóa; khóa 100 kg BD/3300350 → 1 cặp · 100 kg; khớp Vị thế. Lỗi 409 trên giao diện: mở hộp thoại Mở khóa, lệnh được mở từ nơi khác, bấm Mở khóa → "Lệnh khóa này đã được mở khóa". Lệnh thử #2 (100 kg) cũng đã mở khóa; chủ dự án chốt **để nguyên dữ liệu demo** (2 lệnh ở trạng thái Đã mở, không có lệnh đang khóa).
- **`NOT_RUN`:** (a) hai lệnh khóa cạnh tranh thật bằng hai kết nối (G8 cấm commit dữ liệu thử); (b) execution plan.

## 3q. Bước 9 — F02b: cấu hình chung, ngưỡng theo cặp, thuộc tính, theo dõi cặp (26/10/2026, nhánh `feat/b12-cau-hinh-nguong`)

Gói module `docs/modules/M02-master-data.md`; story US-ADM-05, US-SUP-02, US-SUP-09 (11 AC). Không đổi schema.

- **SQL (chỉ soạn, CHƯA chạy lên SQL Server):** 8 SP ở `database/procedures/{config,threshold,material,supplier,factory-material}/`. Mọi SP ghi: TRY/CATCH, transaction, nhật ký `{"old":…,"new":…}` cùng transaction (BR-53), chỉ THROW 50400, 50404, 50409. `usp_Config_Get @ForUpdate = 1` khóa dòng `cfg_System`; `usp_Config_Update` nhận 17 tham số, nhật ký chỉ ghi tham số đổi (so JSON cũ/mới bằng `OPENJSON`) nên vừa 1000 ký tự.
- **Server (module `master-data`):** 8 service (mỗi use case một service), `ConfigController` (`/config/system`, `/config/thresholds`), thêm `PUT` vào `materials`, `suppliers`, `factory-materials`; repository `SqlConfigRepository`, `SqlCatalogWriteRepository`. Domain mới: `fullSystemConfig.ts` (17 tham số, 5 tham số BR-49 → BR-51, BR-48, BR-44), `thresholdWarnings.ts` (BR-12c). Domain chép từ FE (`systemConfigRules`, `thresholdRules`, `catalogRules`, `thresholds`) **không sửa**, nay có test đáp án tính tay.
- **Giao diện:** `/catalog` thành 6 tab (thêm "Ngưỡng theo cặp", "Cấu hình chung"); nút Sửa PIC, số lẻ / Sửa lead time / Tắt-Bật theo dõi / Ngưỡng chỉ hiện theo quyền; hộp xác nhận hai bước BR-52; hộp cảnh báo mềm BR-12c; lỗi BR-12b liệt kê cặp.
- **Quyết định trong task:** (1) **atomicity BR-12b:** repository mở MỘT transaction: `usp_Config_Get @ForUpdate = 1` → `guard` (domain của Service) → SP ghi; cả "đổi cấu hình chung" lẫn "ghi đè ngưỡng" đi qua khóa này nên không chạy xen nhau; (2) **BR-52 nằm trong SP** (kiểm tổng PO Pending > 0 rồi ghi cùng transaction, như BR-28a của F06); "bản PO Pending mới nhất" = `SnapshotDate` lớn nhất của `fact_PO_Pending`; (3) BR-12b trả **409** kèm danh sách cặp (theo Gói module M02; bản FE trả 400); (4) route theo cặp dùng hai id: `PUT /factory-materials/:factoryId/:materialId/tracking`, `PUT|DELETE /config/thresholds/:factoryId/:materialId` (đã sửa M02); (5) BR-12c: `PUT` ngưỡng trả `{ values, warnings }`, nhu cầu tháng lấy từ `LoadPositionRowsService` (cùng đường tính với vị thế); lỗi khi tính cảnh báo chỉ ghi log vì dữ liệu đã lưu; (6) `PUT /config/system` bắt đủ 17 tham số (thay cả dòng).
- **Kiểm tra đã chạy (26/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS (thêm `masterDataConfigDomain` 76 ca, `configSqlContract` 45, `config.e2e` 97; `catalog.e2e` chỉnh theo route mới), `npx tsc --noEmit`, `npm run build` PASS, `npm run lint` 2 cảnh báo cũ; `client/`: `npm run build` PASS.
- **Giao diện (Playwright MCP, ảnh `docs/playwright-mcp/kq-cauhinh-*.png`):** kiểm trên **API tạm** (Controller, Guard, Service, domain, `calculatePosition` thật; repository giả; tài khoản giả của harness, không dùng tài khoản demo; file tạm đã xóa), **không phải DB thật** vì 8 SP chưa có trên DB. PLANNER: tắt cặp HG/3302060 (PO 20.825 kg) → hộp xác nhận hai bước → tắt được, cặp biến mất khỏi bảng Vị thế; ghi đè Overstock 60 + định mức 1.000 kg cho BD/3400701 → cảnh báo "lớn hơn nhu cầu tháng 0,6 tấn/tháng (Forecast), vẫn lưu"; ADMIN: Overstock 20 → 409 liệt kê cặp HG/3400225, sau đó đặt Warning 30 lưu được. VIEWER 375px nền tối: không cuộn ngang, ô nhập khóa, không có nút Lưu, tab Nguyên liệu không có nút sửa.
- **`test:db` (chủ dự án chạy 8 SP, 26/10/2026): PASS 128/128** (12 file), gồm 27 ca `config.db.test.ts`. Lần chạy đầu có 1 ca đỏ ở `blocks.db.test.ts` (AC-VIE-03.1, phân trang): không do F02b, mà do DB demo nay có sẵn lệnh khóa thật (kiểm tay bước 8) chen vào trang; đã sửa test lọc `search: 'ZZ31'` cho hai lệnh sắp xếp và phân trang, 17/17 PASS.
- **Giao diện với DB thật (Playwright MCP, tài khoản demo `admin`, `demo_planner`, `demo_factory`, chỉ đọc):** `GET /config/system` trả đủ 17 tham số mặc định (7, 15, 75, 90, 60, 20, 30, 2, 7). ADMIN: tab Nguyên liệu và Nhà cung cấp có nút sửa, Cặp theo dõi chỉ có nút "Ngưỡng" (không có Tắt theo dõi), Cấu hình chung có nút Lưu; PLANNER: có "Tắt theo dõi" và "Ngưỡng", không có nút sửa NL / NCC, Cấu hình chung chỉ xem; FACTORY (gán BD): chỉ thấy 12 cặp BD, không có nút nào. DB chưa có dòng ghi đè ngưỡng nào.
- **Kết quả kiểm giao diện F02b có GHI trên DB demo thật (26/10/2026, chủ dự án cho phép; Playwright MCP, API + DB `PremixTrack_V3` thật, ảnh `docs/playwright-mcp/kq-cauhinh-db-*.png`; gộp vào PR bước 11):** PLANNER: ghi đè Warning 5 → 400 "Warning phải lớn hơn Critical chung (7)"; Warning 20 + Overstock 60 + định mức 1.000.000 kg cho BD/3300350 → lưu, **không có cảnh báo BR-12c vì DB demo chưa nạp Forecast** (cặp không có nhu cầu tháng, đúng quy tắc), chi tiết cặp ở Vị thế hiện ngưỡng 7 / 20 / 60 nguồn "Ghi đè của cặp"; xóa ghi đè qua hộp xác nhận → về mặc định. Tắt theo dõi BD/3300350 (không PO) → cặp biến khỏi Vị thế, bật lại; BD/2300138 còn PO 90.076 kg → hộp xác nhận hai bước (Giữ theo dõi: không đổi; Vẫn tắt: tắt, thông báo đã xác nhận). ADMIN: đổi Warning 16 + StaleDataDays 3 → lưu, "Lần sửa gần nhất: admin", Vị thế cặp BD/3300350 dùng Cảnh báo 16; có ghi đè Warning 20, đặt Overstock 19 → 409 "1 cặp … BD/3300350: Warning 20 · Overstock —", không lưu; sửa PIC + số lẻ NL 2300138 và lead time NCC đầu bảng → lưu, đọc lại thấy đổi. **Đã hoàn lại hết:** cấu hình về 7, 15, 75, 90, 1000, 28, 3, 14, 3, SNAPSHOT, 7, 30000, 60, 20, 30, 2, 7 (chỉ còn khác: `UpdatedBy` = admin, `UpdatedAt` = 26/10/2026 thay vì rỗng, 17/10), không còn dòng ghi đè ngưỡng, cặp BD/3300350 và BD/2300138 đang theo dõi, PIC NL 2300138 rỗng, số lẻ 0, lead time NCC đầu bảng rỗng. Nhật ký thao tác giữ lại các dòng `config.update`, `threshold.upsert|delete`, `factory-material.track`, `material.update`, `supplier.update`.
- **`NOT_RUN`:** (a) ~~mọi thao tác GHI trên giao diện với DB thật~~ (đã kiểm sau đó, xem dòng "Kết quả kiểm giao diện F02b có GHI" ngay trên; phần còn lại của dòng này là tình trạng lúc đó) (lưu cấu hình, tắt cặp, ghi đè ngưỡng): chưa được phê duyệt ghi lên DB demo nên không bấm Lưu, DB demo không bị đổi; hành vi ghi chỉ kiểm bằng `test:db` (trong transaction) và API tạm; (b) nguồn "số sửa tay" của BR-12c qua API (F04b bước 12; domain có ca); (c) execution plan; (d) vai trò VIEWER trên giao diện thật (đã kiểm bằng e2e 403 và giao diện API tạm).

## 3r. Bước 11 — F08: đề nghị mua (26/10/2026, nhánh `feat/b13-de-nghi-mua`)

Gói module `docs/modules/M08-purchase-request.md` (đã duyệt 26/10/2026); story US-SUP-07 (AC-SUP-07.1 → .4, AC-08.01 → .05). Không đổi schema (`fact_Purchase_Request` đã đủ cột và ràng buộc). F08b (Danh sách cần mua, `PROPOSED`, bước 15) **không làm**.

- **SQL (chủ dự án đã chạy lên DB 27/10/2026):** `database/procedures/_types/PurchaseRequestLineList.sql` và 4 SP ở `database/procedures/purchase-request/`: `usp_PurchaseRequest_List`, `_Create`, `_ChangeStatus`, `_GetForExport`. Mọi SP ghi: TRY/CATCH, transaction, nhật ký `{"old":…,"new":…}` cùng transaction (BR-53), chỉ THROW 50400 / 50404 / 50409 (G7). `_Create` nhận TVP, kiểm hết dòng rồi mới INSERT (một dòng lỗi → không ghi dòng nào), sinh mã `PRyyMMdd-nnn` dưới `UPDLOCK, HOLDLOCK` trên đúng tiền tố ngày (hai request cùng lúc được tuần tự hóa), ngày tạo do ứng dụng truyền (G9).
- **Server (module `purchase-request`):** 5 service (mỗi use case một service), `PurchaseRequestsController`, `SqlPurchaseRequestRepository`, `XlsxRequestWorkbookBuilder` (qua port). Gợi ý = `suggestPurchaseQty` (domain có sẵn) trên **kết quả vị thế đã tính** (`LoadPositionRowsService`, nay trả thêm `config` và `lastSuppliers`; Bảng điều khiển không bị ảnh hưởng), trừ đề nghị SENT; NCC điền sẵn = NCC của dòng PO Pending gần nhất; ngày cần = `prefillNeedBy`. Domain `requestRules.ts` giữ nguyên (không sửa). Quyền view (ADMIN, PLANNER), create, status, export (chỉ PLANNER).
- **Giao diện:** `/purchase-requests` (menu "Đề nghị mua"): tab Gợi ý (chọn dòng giữ khi đổi trang, sửa lượng, NCC, ngày cần, lỗi theo dòng), tab Danh sách đề nghị (lọc trạng thái, nhà máy, khoảng ngày; chọn dòng → Xuất Excel; hộp thoại đổi trạng thái, MATCHED nhập số PO, hủy có xác nhận). Dùng `DataTable` chung; nút theo quyền.
- **Quyết định / giới hạn:** (1) **BR-27b → BR-27f chưa làm** (gợi ý khớp PO, cảnh báo số PO không có trong PO Pending, cờ `PO_MATCH_SUGGESTED`): đặc tả 5.8 chỉ nêu BR-27, BR-27a; hoãn. (2) NCC điền sẵn mới dùng mức đầu của BR-27d (PO Pending gần nhất); các mức dự phòng (phiếu nhận, kế hoạch giao, đề nghị cũ) chưa làm. (3) Xuất Excel là POST trả file (không bọc gói JSON), thiếu bất kỳ id nào → 404. (4) Tìm danh sách đề nghị khớp cả mã đề nghị, số PO, mã và tên NL.
- **Kiểm tra đã chạy (26/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS 1797 ca (73 file; thêm `purchase-request.e2e` 24 ca, `purchaseRequestSqlContract` 25, `purchaseRequestServices` 5), `npx tsc --noEmit`, `npm run build`, `npm run lint` (không cảnh báo mới); `client/`: `npm run build` PASS.
- **`test:db` (chủ dự án chạy, 27/10/2026): PASS 147/147** (13 file), gồm 19 ca `purchaseRequest.db.test.ts` (mã liên tục PR…-001..003, nối tiếp 004, 005, qua ngày đánh lại 001; một dòng lỗi → 50400 không ghi gì; MATCHED thiếu PO → 50400; từ trạng thái cuối → 50409; không có → 50404; GetForExport; lọc, sắp xếp mọi cột, phân trang, phạm vi nhà máy).
- **Giao diện với DB thật (Playwright MCP, 27/10/2026, tài khoản demo `demo_planner`, `admin`, `demo_factory`, `demo_viewer`; ảnh `docs/playwright-mcp/kq-demua-db-*.png`):** PLANNER: tab Gợi ý trên ngày chốt 23/10/2026, 20 dòng/trang, số khớp công thức (BD/2300138: 241.530 − PO 90.076 = 151.454 kg); chọn BD/3300350 (Vitamin E 50%, 1.534 kg) → tạo → **PR261027-001** (SENT), nút Xuất Excel tải file `de-nghi-mua-2026-10-27.xlsx`; tab Danh sách thấy đề nghị; đổi sang CANCELLED qua hộp xác nhận → "Đã hủy"; 375px không cuộn ngang, nền tối đúng. ADMIN: xem được danh sách, không checkbox, không nút Tạo / Đổi trạng thái / Xuất. FACTORY và VIEWER: menu không có "Đề nghị mua", mở đường dẫn → "Không có quyền", API `GET` / `POST` trả 403. **Đã ghi lên DB demo và dọn lại:** 1 đề nghị PR261027-001 ở trạng thái CANCELLED (đề nghị không xóa được) và 3 dòng nhật ký `purchase-request.create`, `.export`, `.status`; không còn dữ liệu thử nào khác.
- **Giao diện với API tạm (26/10/2026, trước khi SP lên DB):** kiểm các luồng lỗi theo dòng (ngày cần quá khứ → "HG · PR-PO: Không được trước hôm nay", không tạo đề nghị nào), MATCHED thiếu PO, ảnh `kq-demua-*.png` (repository giả, tài khoản giả của harness).
- **`NOT_RUN`:** (a) hai request tạo cùng lúc **thật** (cần commit, trái G8; chỉ kiểm tĩnh khóa UPDLOCK, HOLDLOCK và mã liên tục trong một transaction); (b) execution plan của `_List`, `_Create`; (c) BR-27b → BR-27f (hoãn, mục "Quyết định / giới hạn").

## 3s. Bước 12 — F04b: nhu cầu tháng sửa tay, cờ PO trễ, cờ BR-49 → BR-51 (27/10/2026, nhánh `feat/b14-nhu-cau-sua-tay`)

Gói module `docs/modules/M04-position.md` (phần F04b); story US-LOC-03 (AC-LOC-03.1 → .5), US-POS-02 (AC-POS-02.3, .4), AC-VIE-02.2 (API ghi trả 403).

- **SQL (chỉ soạn, CHƯA chạy lên SQL Server):** `demand-override/usp_DemandOverride_List` (lọc, tìm, sắp xếp, phân trang), `_History` (một cặp + ngày chốt mới nhất; 50404 khi cặp không có), `_Create` (chỉ INSERT, nhật ký `demand-override.create` cùng transaction, JSON `{"old","new"}` theo BR-53, 50400 / 50404). `position/usp_Position_LoadSnapshot` mở rộng lên 12 tập: tập 1 thêm `UnusedStockDays`, `ReorderCoverDays`, `UsageDeviationPct`; tập 3 (Movement) lùi ngày đầu về đầu tháng của C − N khi cần; tập 12 `MovementFirstDate` (từ `sys_Import_Batch`, không quét bảng Movement). Không đổi schema. Vẫn chỉ trả dữ liệu thô (G3).
- **Domain (một nơi, G3):** `position/domain/stockFlags.ts` mới: `UNUSED_STOCK` (SOH > 0, file Movement sớm nhất của hệ thống ≤ C − N, không ngày nào có Wip Issue phát sinh > 0 trong (C − N, C]), `REORDER_NEEDED` (có nhu cầu và số ngày được bảo vệ đang hiển thị < ngưỡng), `USAGE_DEVIATION` (nhu cầu tháng > 0, ngày chạy máy ≥ MinActiveDays, |lệch| > ngưỡng; trả chiều và %). Ba cờ gắn ở `position-row.ts`, không sửa `calculatePosition` (chép từ FE, chỉ thêm 3 mã vào kiểu `DataWarning`); không đổi mức (BR-10). Cờ vào đếm cảnh báo của Bảng điều khiển (BR-50). 4 tham số BR-48 → BR-51 đã được kiểm ở `master-data/domain/fullSystemConfig.ts` từ bước 9 (có test AC-ADM-05.4), nên không thêm gì vào `systemConfigRules`.
- **Server (module `demand-override` mới):** 3 service (danh sách, lịch sử, tạo), repository, controller, DTO, Swagger. `GET /demand-overrides` (`position.view`), `GET /demand-overrides/history` (`position.view`; đường dẫn thêm so với bản duyệt), `POST /demand-overrides` (`demand-override.edit`; 201; 400 kg âm / thiếu lý do / tháng hoặc ngày không được sửa / NM, NL ngừng dùng; 403; 404; 409 bỏ sửa tay khi tháng chưa có số sửa tay). Quy tắc tháng, ngày áp dụng dùng `overrideRules.ts` có sẵn (không viết lại). `GET /position` trả thêm cờ và `usageDeviation`; lọc theo cờ dùng ba mã mới.
- **Giao diện:** mục "Nhu cầu tháng" ở `/position/detail` (hai tháng sửa được, lịch sử, Sửa, Bỏ sửa tay, Dùng Forecast mới khi có cờ Forecast mới hơn; nút chỉ hiện khi có quyền và cặp thuộc nhà máy được gán); bảng vị thế và chi tiết hiện cờ mới, "PO trễ hạn nhận (n tháng m ngày)", "Tiêu hao lệch dự báo: tăng/giảm x%"; ô lọc cờ có thêm 3 cờ. Sau khi lưu, trang tải lại số đã tính ở server (giao diện không tính lại).
- **Quyết định trong task:** (1) "Dùng Forecast mới" và "Bỏ sửa tay" cùng gọi `POST` với `demandKg: null` (BR-05b), khác nhau ở lời nhắc và lý do gợi ý; (2) `REORDER_NEEDED` so với số ngày được bảo vệ **đang hiển thị** (làm tròn 1 chữ số), bằng ngưỡng thì chưa gắn cờ; (3) "đủ dữ liệu Movement" của BR-49 xét theo toàn hệ thống (file Movement sớm nhất), không theo từng cặp, vì cặp không có dòng Movement nghĩa là không phát sinh; (4) cấu hình thiếu (NaN) thì `USAGE_DEVIATION` không gắn cờ, tránh gắn cờ hàng loạt nếu server bản mới chạy trước khi SP được cập nhật; (5) `History` không phân trang (một cặp, vài dòng mỗi tháng), danh sách tổng `GET /demand-overrides` có đủ phân trang.
- **Kiểm tra đã chạy (27/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS 77 file / 1.940 ca (trước bước này 1.816), `npm run build`, `npx tsc --noEmit` PASS, `npm run lint` không cảnh báo mới (còn 2 cảnh báo cũ `suggestDeliveries.ts`); `client/`: `npm run build` PASS. Test mới: `unit/stockFlags`, `unit/demandOverrideDomain`, `unit/demandOverrideSqlContract`, `e2e/demandOverride`, `db/demandOverride` (chưa chạy); sửa `positionSqlContract`, `positionServices`, `dashboard.e2e` (cờ mới vào đếm: 4 → 6 cặp có cờ, đáp án tính tay trong chú thích).
- **Giao diện (Playwright MCP, ảnh `docs/playwright-mcp/kq-suatay-*.png`):** chạy trên **máy chủ API tạm** (Guard, service, domain thật; repository giả theo dữ liệu fixture; 4 tài khoản giả cùng tên vai trò, mật khẩu tạm của riêng lần chạy này; file tạm đã xóa) vì SP chưa có trên DB. PLANNER: sửa BD/3400701 10.000 kg → DOI 90,4 → 5,7, mức Nguy cấp, cờ "Nhu cầu sửa tay", "Cần đặt hàng", "Tiêu hao lệch dự báo: giảm 94.8%", lịch sử 1 dòng; FACTORY (gán HG): thấy 2 dòng HG, có Sửa / Bỏ sửa tay / Dùng Forecast mới; VIEWER: thấy lịch sử, không có nút; ADMIN: không có nút; 375px không cuộn ngang. Chưa kiểm lại nền tối bằng trình duyệt (lớp `dark:` dùng như các màn hình khác).
- **`test:db` (chủ dự án chạy 27/10/2026 sau khi chạy 4 SP):** lần 1: 162/163, 1 ca FAIL `position.db.test.ts` "AC-POS-01.3": cửa sổ Movement của SP nay lùi tới đầu tháng của C − `UnusedStockDays` nên lấy thêm dòng 2099-01-20 mà ca cũ kỳ vọng "không lấy". Lỗi của kỳ vọng ca test, không phải của SP; đã sửa ca (thêm dòng 2098-12-15 làm mốc "ngoài cửa sổ", đổi kỳ vọng). **Lần 2 (sau khi sửa): PASS 14 file / 163 ca** (gồm 16 ca `demandOverride.db.test.ts`, 7 ca `position.db.test.ts`).
- **Giao diện với DB thật (Playwright MCP, server và client thật, ảnh `docs/playwright-mcp/kq-suatay-db-*.png`):** `demo_planner`: sửa BD/2300138 (factoryId 1494) 50.000 kg tháng 10/2026 → 201, cờ "Nhu cầu sửa tay", "Tiêu hao lệch dự báo: tăng 1252.6%", lịch sử 1 dòng; rồi "Bỏ sửa tay" → dòng mới, cặp về dự báo của file (lịch sử 2 dòng). `demo_factory`: chỉ thấy nhà máy 1494, có nút Sửa, thấy lịch sử, 375px không cuộn ngang. `demo_viewer`: 20 dòng/trang, thấy lịch sử, không nút. API trực tiếp: VIEWER và ADMIN `POST /demand-overrides` → 403 (GET lịch sử 200); FACTORY nhà máy ngoài phạm vi 403, kg âm 400, thiếu lý do 400, cặp không có 404, không token 401. Lọc cờ trên DB demo: `REORDER_NEEDED` 44 dòng; `UNUSED_STOCK`, `USAGE_DEVIATION`, `PO_LATE_RECEIPT` 0 dòng (DB demo chưa nạp Forecast, mới có Movement vài ngày nên chưa đủ N = 60 ngày, và chưa có PO đủ cũ), đúng như BR-49 "chưa đủ dữ liệu".
- **Đã ghi thật lên DB demo (không dọn được, bảng chỉ thêm dòng):** 2 dòng `fact_Demand_Override` của BD / 2300138 (factoryId 1494, materialId 1379), tháng 10/2026, ngày áp dụng 23/10/2026: 50.000 kg (lý do "Kiểm thử F04b trên DB demo") rồi "bỏ sửa tay" (lý do "Hoàn lại sau kiểm thử F04b"), người sửa `demo_planner`; kèm 2 dòng nhật ký. Cặp đã về dự báo của file.
- **`admin` trên DB thật (trình duyệt):** thấy lịch sử 2 dòng, không có nút Sửa / Bỏ sửa tay (`kq-suatay-db-admin.png`). **Nền tối** (emulate `prefers-color-scheme: dark`): nền, chữ, đầu bảng đổi đúng (`kq-suatay-db-admin-toi.png`).
- **Đo hiệu năng (27/10/2026, login chỉ đọc không có quyền `EXECUTE` và `SHOWPLAN`, nên không lấy được plan XML; chạy thân truy vấn như SELECT với `SET STATISTICS IO, TIME ON`, DB demo: 72 cặp, 353 dòng Movement, 2 dòng sửa tay):** Movement cửa sổ mới (từ 01/08 vì N = 60; dữ liệu thật mới từ 19/10): 353 dòng, 4 logical reads trên `fact_Inventory_Movement`, 4 ms CPU; `MovementCoverage` (`sys_Import_Batch`): 6 logical reads, 1 ms; `usp_DemandOverride_List` (trang 20): 2 logical reads trên `fact_Demand_Override`, 1 ms; `_History`: 2 logical reads, 0 ms. Chưa thêm chỉ mục: số đo nhỏ; truy vấn Movement dùng `IX_Mov_FacMat`. Ước lượng khi đủ 90 ngày: khoảng 72 cặp × 90 dòng = 6.500 dòng, cùng cách truy cập; đo lại khi có dữ liệu nhiều tháng.
- **`NOT_RUN`:** plan XML thật (cần quyền `SHOWPLAN`) của `usp_Position_LoadSnapshot` mới và `usp_DemandOverride_List`; đo lại khi Movement đủ nhiều tháng; nền tối của hộp thoại Sửa (hộp thoại dùng chung `Dialog.tsx` đã có lớp `dark:`).

## 3t. Bước 10 — F07: kế hoạch giao tuần (27/10/2026, nhánh `feat/b15-ke-hoach-giao`)

Gói module `docs/modules/M07-delivery-plan.md` (phần lưới tuần); story US-SUP-06, US-LOC-01, US-VIE-03 (phần kế hoạch giao). Q-003 (b) chống ghi đè lưới chốt 27/10; **Q-023 chốt (a): lưới không phân trang**; Q-024: F04c (`suggestions`, AC-SUP-05) là bước 13, không làm ở đây.

- **SQL (chủ dự án đã chạy 27/10/2026, đã kiểm lại bằng login chỉ đọc):** `delivery-plan/usp_DeliveryPlan_GetWeek` (3 tập: mốc `LastUpdatedAt` theo phạm vi LƯU, dòng kế hoạch đã lọc, phiếu nhận trong tuần), `_PoOptions` (PO còn lại FIFO), `_SaveWeek` (TVP `dbo.DeliveryPlanChangeList` Op I/U/D; khóa `UPDLOCK, HOLDLOCK` rồi so mốc, lệch → `THROW 50409` trước mọi lệnh ghi; kiểm từng thay đổi 50400/50403/50409; nhật ký `delivery-plan.save` BR-53 `{"changedCells","oldTotalKg","newTotalKg"}`; trả mốc mới và tổng theo PO để domain cảnh báo BR-26d). Không đổi schema.
- **Server:** module `delivery-plan` (controller, DTO, Swagger, 3 service, `ports.ts`, repository gọi SP). `GET /delivery-plans` và `/po-options` (`delivery-plan.view`), `PUT /delivery-plans` (`delivery-plan.edit`). Service chỉ gọi domain có sẵn (`parseSaveBody`, `gridToRows`, `planChanges`, `rowsToGrid`, `reconcile`, `overRemaining`), không viết lại công thức. FACTORY: phạm vi nhà máy gán (`OnlyUserID`), nhà máy ngoài phạm vi → 403 (mặc định từ chối).
- **Giao diện:** `/delivery-plans` ("Kế hoạch giao" ở menu): chọn tuần (Thứ 2, nút ‹ ›), lọc NM, NL, NCC, tìm; lưới nhập tấn kèm đã nhận, còn thiếu; Thêm dòng (chọn PO FIFO thì NCC điền theo PO), Xóa dòng, Lưu kế hoạch (chỉ khi có `delivery-plan.edit`); lỗi theo từng ô; cảnh báo vượt PO; 409 hiện "Lưới đã được người khác lưu, tải lại" kèm nút Tải lại lưới; hỏi trước khi bỏ thay đổi chưa lưu.
- **Quyết định trong task:** (1) lọc NCC hoặc tìm là lọc hiển thị nên lưới ở chế độ chỉ xem khi đang lọc hai ô này (lưới lọc không đủ dòng của phạm vi lưu, lưu sẽ xóa nhầm); (2) "Còn thiếu" chỉ hiện khi chưa có thay đổi chưa lưu (số do server tính lúc tải); (3) PUT không có thay đổi vẫn gọi SP để kiểm mốc (lưới cũ vẫn 409); (4) hạn chế đã biết của mốc: `UpdatedAt` 1 giây, xóa dòng không phải mới nhất của người khác không bị phát hiện (ghi ở SP và Swagger).
- **Kiểm tra đã chạy (27/10/2026):** `server/`: `npm run build` sạch, `npm test` PASS 79 file / 2.014 ca (22 ca e2e `delivery-plan.e2e.test.ts`, hợp đồng repository ↔ SP, test hợp đồng SP), lint không cảnh báo mới; `client/`: `npm run build` sạch. **`test:db` (chủ dự án chạy): PASS 15 file / 190 ca** (27 ca `deliveryPlan.db.test.ts`).
- **Giao diện với DB thật (Playwright MCP, server và client thật; ảnh `docs/playwright-mcp/kq-kehoach-*.png`):** `demo_planner`: nhập 1,0005 tấn → 400 tô đỏ đúng ô T3 "tối đa 3 số lẻ"; sửa còn 19 tấn, lưu 1,5 + 19 tấn vào PO còn 20,207 tấn → lưu được, cảnh báo "sau ngày chốt 23/10/2026 là 20.5 tấn, PO còn lại 20.207 tấn"; xóa dòng rồi lưu để dọn. `demo_factory` (BD): chỉ thấy BD ở ô chọn nhà máy. `demo_viewer`, `admin`: xem lưới, không có Thêm dòng, Lưu, Xóa. 375px: trang không cuộn ngang (lưới cuộn trong khung). Nền tối đúng.
- **Đã ghi thật lên DB demo:** tuần 26/10/2026, HG/2300138, PO HG/PO/000015088: một lần lưu (2 ô) rồi xóa (1 dòng) để dọn, kèm 2 dòng nhật ký `delivery-plan.save` (người lưu `demo_planner`). Bảng kế hoạch về lại trống cho tuần đó.
- **`NOT_RUN`:** (a) 409 hai người cùng sửa trên giao diện thật (hai phiên trình duyệt): đã có ở e2e và `test:db`; (b) execution plan ba SP (cần quyền `SHOWPLAN` và chủ dự án duyệt lệnh); (c) đường dự phóng 28 ngày cập nhật sau lưu (AC-LOC-01.1, AC-SUP-06.1) và (d) AC-SUP-05.1 → .3: đã làm ở bước 13, mục 3u.

## 3u. Bước 13 — F04c: dự phóng 28 ngày, đề xuất lịch giao (27/10/2026, nhánh `feat/b16-du-phong-de-xuat`)

Gói module M04 và M07 (phần F04c); story US-SUP-05, US-POS-01, US-LOC-01, US-SUP-06 (phần dự phóng). **Q-024 xác nhận** (F04c là bước 13 riêng). **Q-025 chốt (a) 27/10/2026:** làm theo domain đã chép (thiếu PO thì giao tối đa PO còn lại, ghi thiếu nguồn rồi dừng); **chưa làm, để sau:** dòng "PO bổ sung sau" và NCC mặc định BR-27d của BR-36, BR-36d (tạo nhiều đề nghị mua từ khung thiếu nguồn), vì `business-rules.md` (đồng bộ từ FE 24/10) lệch với đặc tả 1.3 và domain.

- **Không đổi SP, không đổi schema.** `usp_Position_LoadSnapshot` (12 tập, bước 12) đã trả đủ: PO có ngày tạo và NCC, kế hoạch giao sau C, NCC gần nhất kèm lead time, `SafetyDays`, `DeliveryDays`, `DeliveryQtyKg`. Chỉ thêm ở repository việc map hai cột `PairDeliveryDays`, `PairDeliveryQtyKg` (SP đã trả sẵn, trước đây bỏ qua). Vì vậy **không có cổng `test:db` cho PR này**.
- **Server:** `position/services/pair-projection.ts` ráp đầu vào một cặp (số ngày an toàn BR-35, lượng một chuyến BR-36a, hàng về tầng 1 BR-34, lead time BR-34a) rồi gọi `projectStock` / `suggestDeliveries` ở `domain/` (một nơi tính, G3). `GET /position/detail` thêm `projection` (null khi không nhu cầu; `position.view`). `LoadSuggestionBasesService` (position) nạp đầu vào mọi cặp trong bộ lọc ở ngày chốt mới nhất; `SuggestPlanWeekService` (delivery-plan) điền E = max(C+1, hôm nay theo AppClock), H = Chủ nhật, lọc lần giao trong tuần, đếm lần giao trước tuần, đổi kg → tấn 3 số lẻ. `GET /delivery-plans/suggestions?weekStart&factoryId&materialId` (`delivery-plan.edit`; chỉ đọc; tuần đã qua → `PAST_WEEK`, chưa có ngày chốt → `NO_SNAPSHOT`, cả hai 200 không cặp nào). `DeliveryPlanModule` import `PositionModule`.
- **Giao diện:** nút "Đề xuất" trên `/delivery-plans` (chỉ khi có `delivery-plan.edit` và lưới đang sửa được): điền ô nháp (nền tím, nhãn "Nháp", ⓘ giải thích: mốc, trễ, tồn trước giao, lượng một chuyến và nguồn, số chuyến, PO còn lại, DOI sau giao); PO đã có dòng thì điền ô trống, ô đã có số giữ nguyên; bấm lại thay nháp, không nhân đôi; chưa Lưu thì chưa ghi. Khung "Thiếu nguồn" theo cặp; nút "Đưa vào danh sách cần mua" **tắt** (F08b ở bước 15 chưa có; hệ thống không tự tạo đề nghị mua, đặc tả 5.9). Chi tiết cặp có mục "Dự phóng tồn 28 ngày" (mốc, đường tồn hai tầng, lần giao đề xuất, bảng 28 ngày).
- **Kiểm tra đã chạy (27/10/2026):** `server/`: `npm run build` sạch, `npm test` PASS 81 file / 2.044 ca (mới: `e2e/delivery-plan-suggestions.e2e.test.ts` 17 ca, `unit/pairProjection.test.ts` 6 ca, 2 ca dự phóng ở `e2e/position.e2e.test.ts`; năm ví dụ BR-36c đã có ở `suggestDeliveries.test.ts`); lint chỉ còn 2 cảnh báo `no-new-array` có sẵn ở `suggestDeliveries.ts` (domain chép từ FE, không sửa, G4); `client/`: `npm run build` sạch.
- **Giao diện với DB thật (Playwright MCP, server và client thật; ảnh `docs/playwright-mcp/kq-dexuat-*.png`, `kq-duphong-chitiet-planner.png`):** `demo_planner`, tuần 26/10/2026, ngày chốt 23/10: bấm "Đề xuất" điền 54 ô nháp ở 45 dòng nháp, 34 cặp thiếu nguồn, thông báo "chưa lưu"; bấm lại vẫn 45 dòng (không nhân đôi); 375px không cuộn ngang. `demo_factory`: thấy nút, chỉ cặp nhà máy BD (6 dòng nháp); lọc nhà máy khác → 403 (API). `demo_viewer`: không có nút Đề xuất, Lưu; API 403. `admin`: API 403. Chi tiết cặp: dự phóng 28 dòng, cờ "dưới mức an toàn", thiếu nguồn, lần giao đề xuất. Tuần 12/10 (đã qua): `PAST_WEEK`.
- **Đã ghi thật lên DB demo:** không có (đề xuất chỉ đọc; không bấm Lưu). Mỗi lần đăng nhập có ghi nhật ký đăng nhập như thường lệ.
- **`NOT_RUN`:** (a) execution plan `usp_Position_LoadSnapshot` với dữ liệu lớn (cần quyền `SHOWPLAN` và chủ dự án duyệt lệnh); (b) lưu nháp rồi đường dự phóng đổi trên giao diện DB thật (phần đường dự phóng của AC-LOC-01.1, AC-SUP-06.1 kiểm bằng `unit/pairProjection.test.ts`, không kiểm trên giao diện để khỏi ghi DB); ~~(c) nền tối chỉ kiểm bằng lớp `dark:` của Tailwind, chưa chụp~~ (đã kiểm 28/10/2026, mục 3z); ~~(d) vai trò ADMIN trên giao diện~~ (đã kiểm 28/10/2026: có tài khoản `admin`, không thấy nút ghi ở Kế hoạch giao, mục 3z).

## 3v. Bước 14 — F01c phân quyền động + M09 xem nhật ký (27/10/2026, nhánh `feat/b17-phan-quyen-nhat-ky`)

Gói module M01 (F01c) và M09; story US-ADM-03 (`AC-ADM-03.1 → .4`) và US-ADM-04 (`AC-ADM-04.1 → .5`). Kế hoạch, bảng AC: `docs/plans/TASK-B17-plan.md`. **Q-026** (ghi `Detail` khi sửa vai trò) chốt tạm theo BR-53, không chặn.

- **CSDL (không đổi schema, không migration, `baseline.json` không đổi):** kiểu `_types/PermissionCodeList`; `role/usp_Role_Get`, `_Create`, `_Update`, `_Delete` (vai trò + quyền + nhật ký một transaction, A1 → A4, `THROW` 50400/50403/50404/50409; xóa khi còn người dùng trả `UserCount`); `usp_Role_List` sửa (lọc phạm vi, tìm, sắp xếp `CASE`, phân trang, hai tập); `audit/usp_Audit_List` (chỉ đọc; lọc người, tiền tố hành động, đối tượng, kết quả, khoảng UTC `[từ, đến)`, tìm thoát `%`, `_`, `[`). **Hai lỗi `test:db` lần đầu đã sửa:** mẫu `[^a-z.-]` của SQL Server chặn nhầm dấu `-` và để lọt chữ hoa (đổi sang liệt kê chữ cái, so nhị phân); `usp_Role_Delete` dùng `ROLLBACK` làm hỏng transaction ngoài (đổi `COMMIT`).
- **Server:** `modules/audit/` mới (Controller, Service, Repository, `domain/auditView.ts`: ngày theo `APP_TIMEZONE` → UTC, che mật khẩu/token trong chi tiết); `modules/auth/`: `CreateRoleService`, `UpdateRoleService`, `DeleteRoleService`, `ListPermissionsService`, `domain/permissionCatalog.ts` (nhãn tiếng Việt, nhóm, cờ ADMIN cố định), `GET /roles` có phân trang (mặc định 20; màn hình Tài khoản gọi `?pageSize=all`). ADMIN sửa, xóa → 403 và nhật ký FAILURE đối tượng `sys_Role`.
- **Giao diện:** menu "Phân quyền" (`role.view`) và "Nhật ký" (`audit.view`); Phân quyền: bảng vai trò (phân trang, sắp xếp, lọc phạm vi, tìm), tab "Ma trận quyền" (vai trò × 29 quyền, chỉ xem), hộp thoại tạo / sửa / xem (ADMIN chỉ xem, 20 quyền khóa) / xóa; Nhật ký: bảng chỉ đọc (lọc người, hành động, đối tượng, kết quả, khoảng ngày, tìm), hộp thoại chi tiết theo khóa BR-53; trạng thái tải, trống, lỗi có "Thử lại".
- **Kiểm tra đã chạy (27/10/2026):** `server/`: `npm run build` sạch, `npm test` PASS 84 file / 2.167 ca (mới: `e2e/roles.e2e.test.ts` 39 ca, `unit/roleRules.test.ts`, `unit/auditView.test.ts`); `npm run test:db` PASS **216/216** (chủ dự án chạy sau SP, gồm `roles.db.test.ts` 20 ca, `audit.db.test.ts` 6 ca); lint chỉ còn 2 cảnh báo có sẵn; `client/`: `npm run build` sạch.
- **Giao diện với DB thật (Playwright MCP; ảnh `docs/playwright-mcp/kq-phanquyen-*.png`, `kq-nhatky-*.png`, `kq-roles-375-toi.png`, `kq-audit-375-toi.png`):** `admin`: danh sách 4 vai trò, ma trận 29 quyền × 4 vai trò, ADMIN chỉ xem (20 quyền, không nút Lưu); tạo `ZZ_KIEMTHU` (mã tự viết hoa), trùng tên → "Tên vai trò đã có", sửa bỏ một quyền, xóa; Nhật ký thấy `role.create/update/delete`, chi tiết "Quyền bớt: position.view", không có nút Sửa/Xóa, Từ ngày > Đến ngày báo lỗi. `demo_planner`, `demo_factory`, `demo_viewer`: không có menu Phân quyền, Nhật ký; vào `/roles`, `/audit` → "Không có quyền". 375px không cuộn ngang, nền tối đúng.
- **Đã ghi thật lên DB demo:** tạo, sửa, xóa vai trò `ZZ_KIEMTHU` (đã xóa sạch); ba dòng `role.*` trong `sys_Audit_Log` (chỉ thêm dòng, không dọn được) và các dòng đăng nhập thường lệ.
- **A6 trên giao diện thật (27/10/2026, Playwright MCP, hai trang cùng lúc):** `demo_viewer` đăng nhập, mở Vị thế (200); `admin` bỏ `position.view` của VIEWER; cùng token, request `/position` kế tiếp của `demo_viewer` trả **403**; admin hoàn lại quyền (VIEWER về đủ 6 quyền) → request kế tiếp 200. Ảnh `kq-a6-viewer-sau-bo-quyen.png`. Ghi thật: 2 lần sửa vai trò VIEWER (hoàn lại ngay), 2 dòng `role.update` trong nhật ký.
- **Execution plan `usp_Audit_List` (27/10/2026, `SHOWPLAN_TEXT`, login test sau khi chủ dự án cấp `SHOWPLAN`; không chạy truy vấn):** câu `INSERT INTO #Matched` dùng **Clustered Index Scan** trên `PK_sys_Audit_Log` với điều kiện kiểu `@Tham_số IS NULL OR cột …`; kế hoạch dùng chung cho mọi bộ lọc nên `IX_Audit_At` (khoảng thời gian) và `IX_Audit_User` (người) không được dùng để seek. Bảng mới có 174 dòng nên chưa ảnh hưởng; khi nhật ký lớn sẽ quét cả bảng. Đề xuất (chưa làm, cần chạy lại SP và đo lại): thêm `OPTION (RECOMPILE)` cho câu này; chưa thêm chỉ mục. Câu SELECT cuối không xem được kế hoạch vì `#Matched` chưa tồn tại lúc biên dịch.
- **`NOT_RUN`:** đo lại sau khi sửa (cần dữ liệu nhật ký lớn). Các hành động ghi cũ/mới của F04b, F06, F07 kiểm ở bước của chúng.

## 3w. Bước 15 — F08b: danh sách cần mua (27/10/2026, nhánh `feat/b18-danh-sach-can-mua`; bước 1 CSDL, bước 2 API, bước 3 giao diện)

Gói module M08 (phần F08b, **đã duyệt 27/10/2026**); story US-SUP-10 (AC-SUP-10.1 → .3). Báo cáo bước 0: `docs/plans/TASK-B18-F08b-bao-cao-buoc-0.md`. **Chủ dự án chốt 27/10/2026:** Q-027 (a) server tự tính lại lượng thiếu với E = C+1, H = C+28, body `POST` chỉ gửi cặp, khung ghi rõ "tới hết 28 ngày"; Q-028: `purchase-need.view` cho ADMIN và PLANNER, `purchase-need.edit` chỉ PLANNER (ma trận 54 → 57 dòng); duyệt tên bảng `fact_Purchase_Need`, cột `SnapshotDate`, mã trạng thái `WAITING/CONVERTED/DROPPED`; Q-026 giữ đề xuất, không mở rộng khóa BR-53.

- **Làm ở bước 1 (CSDL + test tĩnh, chưa API, chưa giao diện):** bảng `dbo.fact_Purchase_Need` (migration `004_fact_Purchase_Need.sql`; sửa cùng lúc `PremixTrack_V3_Schema.sql`, ERD, `baseline.json`: 24 → 25 bảng, 225 → 233 cột, CHECK 65 → 67, FK 53 → 55, UNIQUE 16 → 17; đủ 6 loại ràng buộc, mỗi cặp một dòng WAITING nhờ chỉ mục duy nhất có lọc `UX_Need_Waiting`); migration `005_permission_purchase_need.sql` + seed `02_sys_Role.sql` (3 dòng, 57 dòng); mã quyền trong `permissions.ts`, `permissionCatalog.ts` (nhóm mới "Danh sách cần mua"; bộ cố định của ADMIN 20 → 21), `roles-permissions.md`; 3 SP `database/procedures/purchase-need/` (`usp_PurchaseNeed_List`, `_Upsert` với `UPDLOCK, HOLDLOCK`, `_ChangeStatus`; TRY/CATCH, transaction, nhật ký `purchase-need.add/.update/.status` khóa `{"old":…,"new":…}`, chỉ THROW 50400/50404/50409).
- **Quyết định không hiển nhiên:** ADMIN thêm 1 mã nên "bộ 20 quyền cố định" thành 21 (test và `ADMIN_PERMISSIONS` đổi theo); tên constraint theo mẫu có sẵn của schema (`FK_Need_*`, `CK_Need_*`, `UX_Need_Waiting`), không theo mẫu dài của `skill.md`, để đồng nhất file; chưa thêm chỉ mục phụ (chưa có số đo).
- **Bước 2 (API, module `purchase-request`):** `domain/needRules.ts` (kiểm body chỉ cặp, trạng thái đích, làm tròn LÊN kg), `AddPurchaseNeedService` (lấy đầu vào cặp qua `LoadSuggestionBasesService` của `position`, gọi `suggestDeliveries` với E = C+1, H = C+28 = `PROJECTION_DAYS`; không thiếu → 400; cặp không có → 404), `ListPurchaseNeedsService`, `ChangeNeedStatusService` (mỗi use case một service), `SqlPurchaseNeedRepository`, `PurchaseNeedsController` (`GET`; `POST` 201 thêm / 200 cập nhật; `PUT /:id/status`), DTO, Swagger. Phân trang Tất cả/50/20/10, sắp xếp, lọc trạng thái và nhà máy, tìm; phạm vi nhà máy (G5).
- **Bước 3 (giao diện):** tab "Danh sách cần mua" ở `/purchase-requests` (hiện khi có `purchase-need.view`; hộp thoại đổi trạng thái khi có `.edit`, "Bỏ" có xác nhận); nút "Đưa vào danh sách cần mua" ở khung thiếu nguồn của `/delivery-plans` (bật khi có `purchase-need.edit`, tắt kèm chú thích khi không; hiện "Đã thêm" / "Đã cập nhật" kèm lượng tới hết 28 ngày; ghi chú rằng số "thiếu" của tuần khác số của danh sách). `apiRequest` trả thêm `httpStatus` để phân biệt 201 và 200. Flow UF-14 (`USER-FLOWS.md` mục 10).
- ~~**Cần chủ dự án đồng ý sửa đặc tả (chưa sửa):** đặc tả 5.9 dòng "Quyền" ghi "ADMIN, PLANNER thêm, bỏ" lệch Q-028 (ADMIN chỉ xem).~~ Đã sửa 28/10/2026 (đặc tả 1.3.1, mục 3x).
- **Kiểm tra đã chạy (27/10/2026, Windows 11, Node 24):** `server/`: `npm test` PASS 85 file (+ 18 bỏ qua) / 2.214 ca (mới: `unit/purchaseNeedSqlContract.test.ts`; sửa các số 20/29/54 → 21/31/57 ở 8 file test), `npm run build` sạch, `npm run lint` chỉ còn 2 cảnh báo có sẵn ở `suggestDeliveries.ts`.
- **`test:db` (chủ dự án chạy 27/10/2026, sau sao lưu, migration 004, 005, 3 SP): 234/235 PASS**, gồm `purchaseNeed.db.test.ts` 19/19 và `schema.db.test.ts` ma trận 57 quyền, số và tên CHECK/FK/UNIQUE, cột. **1 ca FAIL:** `schema.db.test.ts` G1 "chuỗi tiếng Việt không hỏng" báo `usp_PurchaseNeed_ChangeStatus`: test tìm chuỗi `Ã` bằng so nhị phân, và chú thích SP có chữ hoa hợp lệ "ĐÃ CHUYỂN" (`Ã` = U+00C3) → báo nhầm, không phải lỗi mã hóa. Đã sửa chú thích thành "đã chuyển" và thêm test tĩnh G1 vào `purchaseNeedSqlContract.test.ts`; **chạy lại file SP này** (`CREATE OR ALTER`) rồi `test:db` phải 235/235. Giao diện (Playwright/MCP trình duyệt, `admin`, DB thật): màn hình Phân quyền, tab Ma trận quyền hiện nhóm "Danh sách cần mua" với `purchase-need.view` (ADMIN, PLANNER), `purchase-need.edit` (PLANNER); ADMIN 21 quyền, PLANNER 20 (khớp). Mô tả ADMIN còn chữ "bộ 20 quyền" (dữ liệu trong `sys_Role`): migration 005 đã bổ sung câu `UPDATE` sửa thành 21, chạy lại 005.
- **`test:db` sau khi sửa (chủ dự án chạy lại SP `_ChangeStatus` và migration 005, 27/10/2026): PASS 235/235** (18 file; G1 hết báo nhầm; `purchaseNeed.db.test.ts` 19/19).
- **Kiểm tra bước 2, 3 (27/10/2026):** `server/`: `npm test` PASS 105 file / 2.507 ca (mới: `e2e/purchase-need.e2e.test.ts`, `unit/purchaseNeedRules.test.ts`, `unit/purchaseNeedSqlContract.test.ts` 19 ca; đáp án tính tay 2.810 kg và 2.110 kg), `npm run build` sạch, lint chỉ 2 cảnh báo có sẵn; `client/`: `npm run build` sạch.
- **Giao diện với DB thật (trình duyệt MCP, server và client thật):** `demo_planner`: Đề xuất → nút bật; BD · 2300138 → `POST` 201, "Đã thêm: 676,12 tấn tới hết 28 ngày" (số của tuần là 217,213 tấn: khác nhau là đúng thiết kế, có ghi chú trên khung); bấm lại → 200 "Đã cập nhật", tab Danh sách cần mua vẫn **1 dòng** (676.120 kg, ngày chốt 23/10/2026, Chờ); đổi sang Bỏ (hộp thoại xác nhận) → bảng "Bỏ", mất nút. `admin`: thấy tab và dòng, không có nút đổi trạng thái. `demo_factory`: không có menu Đề nghị mua; ở Kế hoạch giao nút tắt, chú thích "Cần quyền purchase-need.edit (PLANNER)". 375px: không cuộn ngang (scrollWidth 375), nền tối đúng. `demo_viewer`: kiểm bằng e2e (403 mọi đường dẫn), không kiểm giao diện.
- **Đã ghi thật lên DB demo:** 1 dòng `fact_Purchase_Need` (BD · 2300138, trạng thái Bỏ, người thêm `demo_planner`; app không có SP xóa) và 3 dòng nhật ký `purchase-need.add`, `.update`, `.status` (nhật ký chỉ thêm dòng). Dọn tùy chọn (lệnh GHI, chủ dự án chạy): `DELETE FROM dbo.fact_Purchase_Need WHERE NeedStatus = N'DROPPED'` (chỉ khi chắc bảng không còn dòng thật).
- **Execution plan (28/10/2026, `SHOWPLAN_TEXT` bằng login test sau khi chủ dự án cấp `SHOWPLAN`; không chạy truy vấn, không ghi gì):** `usp_PurchaseNeed_ChangeStatus`: `Clustered Index Seek` trên `PK_fact_Purchase_Need` theo `NeedID` (tốt). `usp_PurchaseNeed_Upsert`: các kiểm tra `dim_Factory`, `dim_Material`, `dim_Factory_Material` đều `Clustered Index Seek`; riêng câu đọc dòng WAITING của cặp (`UPDLOCK, HOLDLOCK`) là `Clustered Index Scan` trên `PK_fact_Purchase_Need` thay vì seek `UX_Need_Waiting` (bảng chỉ vài dòng nên trình tối ưu chọn quét). `usp_PurchaseNeed_List`: câu lọc là `Clustered Index Scan` trên `PK_fact_Purchase_Need` với điều kiện kiểu `@Tham_số IS NULL OR cột …` (kế hoạch dùng chung cho mọi bộ lọc), nối `dim_Material`, `dim_Factory`, `sys_User_Factory` đều bằng `Seek` (SHOWPLAN không biết bảng tạm `#Matched` nên đo riêng câu lọc, không đo cả SP). **Kết luận: chưa thêm chỉ mục** (bảng nhỏ: quét vài trăm dòng không đáng kể; chưa có số đo chậm). Cần xem lại khi bảng lớn: ở `Upsert`, quét dưới `HOLDLOCK` khóa cả bảng trong lúc ghi nên hai lần thêm cặp khác nhau cùng lúc phải đợi nhau (không sai kết quả); khi đó cân nhắc ép `WITH (INDEX(UX_Need_Waiting))` hoặc đo lại sau khi bảng có dữ liệu.
- **Kiểm lại giao diện sau merge (28/10/2026, trình duyệt MCP, `demo_planner`, DB thật):** thêm lại BD · 2300138 (dòng cũ đã Bỏ) → `POST` 201, tab Danh sách cần mua có **2 dòng** (Chờ mới + Bỏ cũ): chỉ mục duy nhất có lọc theo WAITING đúng như thiết kế (dòng cũ không chặn dòng mới). Đổi dòng mới sang "Đã chuyển" → bảng hiện "Đã chuyển", mất nút. **Đã ghi thật lên DB demo (thêm):** 1 dòng `fact_Purchase_Need` (Đã chuyển) và 2 dòng nhật ký; cả bảng hiện có 2 dòng demo (Đã chuyển, Bỏ), cùng cặp BD · 2300138.
- **`NOT_RUN`:** (a) ~~`demo_viewer` trên giao diện~~ (đã kiểm 28/10/2026, mục 3z); (b) ~~lượng thiếu làm tròn LÊN kg nguyên (cột DECIMAL(18,0)): chủ dự án chưa có ý kiến về quy ước làm tròn~~ (chốt 28/10/2026: BR-36f, Q-029).

## 3x. Chốt việc chờ 28/10/2026 (nhánh `chore/chot-viec-cho`)

Chủ dự án ủy quyền phiên điều phối đề xuất và chốt; chủ dự án đọc lại ở PR (sửa nếu khác). Chỉ đổi tài liệu, không đổi mã, không chạy SQL.
- **Đặc tả 5.9** (kèm dòng F08 ở mục 3.1 và Q-045) sửa theo Q-028: `purchase-need.view` ADMIN, PLANNER; `purchase-need.edit` chỉ PLANNER. Đặc tả lên 1.3.1.
- **Q-023:** giữ `CONFIRMED` (a) chờ giảng viên; câu hỏi soạn sẵn ở `docs/chuyen-giao/CAU-HOI-GUI-GIANG-VIEN.md` (cùng Q-N02 → Q-N05, R1, R2, Q-005), bảng theo dõi để trống, chưa gửi.
- **Làm tròn kg F08b:** LÊN kg nguyên (BR-36f, Q-029 `CONFIRMED`); đối chiếu `needRules.ts` khớp, không sửa code.
- **Q-019 dự phòng debug:** 10–18/11 debug, nghiệm thu; 19–21/11 deploy, báo cáo, slide; 22–24/11 đệm; nộp 25/11 (kế hoạch mục 4).
- **Phát hiện khi soạn:** danh sách công nghệ xin duyệt còn ghi `xlsx 0.18.5` và `@tanstack/react-query`, nhưng code đã dùng `xlsx` 0.20.3 từ CDN SheetJS và client không còn react-query; chủ dự án cân nhắc sửa danh sách trước khi gửi thầy (chưa sửa ở PR này vì ngoài phạm vi).

## 3z. Kiểm giao diện bổ sung 28/10/2026 (nhánh `chore/dong-notrun-giao-dien`)

Playwright MCP, server và client thật (checkout chính, cùng commit `dev` 18973e8), DB `PremixTrack_V3`. Ảnh `docs/playwright-mcp/kq-ra-soat-*.png`. Tài khoản `admin`, `demo_planner`, `demo_viewer`. Mã nguồn không bị sửa.

| # | Mục | Kết quả |
|---|---|---|
| 1 | F04c: Đề xuất → sửa ô → LƯU → đường dự phóng 28 ngày; dọn lại | **Một phần.** PASS: "Đề xuất" (HG · 2300138, tuần 26/10) điền 1 ô nháp T7 = 20,207 tấn kèm ⓘ giải thích, sửa thành 10 (`kq-ra-soat-f04c-de-xuat.png`). **`NOT_RUN`: bước Lưu kế hoạch**: lệnh ghi lên DB demo dùng chung bị bộ phân loại quyền của phiên chặn (không vòng qua); nháp bỏ khi rời trang, chưa ghi gì. Cần chủ dự án cho phép (hoặc tự bấm) rồi chạy lại: lưu, mở chi tiết cặp, kiểm đường dự phóng, xóa dòng và lưu để dọn |
| 2 | Nền tối (`prefers-color-scheme: dark`) | **PASS.** Nền, chữ, viền, đầu bảng, ô nhập, nút, nhãn trạng thái đều đọc được, không có chữ đen trên nền tối: lưới Kế hoạch giao có ô nháp (`kq-ra-soat-toi-kehoach.png`), khung Thiếu nguồn + nút "Đưa vào danh sách cần mua" (`-thieunguon.png`), Vị thế và chi tiết cặp (`-vithe.png`, `-chitiet-cap.png`), hộp thoại Sửa nhu cầu tháng (`-hop-suanhucau.png`), Đề nghị mua tab Gợi ý và Danh sách cần mua (`-demua.png`, `-canmua.png`), Tồn bị khóa và hộp thoại Khóa hàng (`-khoa.png`, `-hop-khoa.png`), Danh mục: Cặp theo dõi, Ngưỡng theo cặp (+ hộp thoại Thêm ghi đè), Cấu hình chung (`-catalog-*.png`, `-hop-nguong.png`), Nhật ký, Phân quyền, Tài khoản (`-nhatky.png`, `-phanquyen.png`, `-taikhoan.png`). **Chưa chụp (`NOT_RUN`):** hộp thoại Tạo đề nghị mua / Đổi trạng thái / Hủy, Tạo vai trò, Xem chi tiết nhật ký (cùng lớp `Dialog.tsx` đã kiểm; mở được chỉ khi bấm thao tác ghi hoặc cần dữ liệu riêng) |
| 3 | ADMIN trên giao diện | **PASS.** `admin` đăng nhập được (có sẵn từ F01a, mục 3k). Menu có Tài khoản, Phân quyền, Nhật ký. Kế hoạch giao, Tồn bị khóa, Điều chuyển, Vị thế: không có nút ghi nào; Đề nghị mua, Danh mục: chỉ có các tab. Phân quyền, Nhật ký, Tài khoản dùng được |
| 4 | F08b `demo_viewer` | **PASS.** Menu không có "Đề nghị mua"; vào `/purchase-requests` → màn "Không có quyền" (không có tab, không gọi API); `GET /purchase-needs`, `/purchase-requests` → 403 (`kq-ra-soat-f08b-viewer.png`). Không lỗi vỡ giao diện, không lỗi trang |
| 5 | F07 409 hai phiên | **`NOT_RUN`.** Cần hai lần Lưu thật lên DB demo; cùng lý do mục 1 (bị chặn). 409 vẫn được kiểm bằng e2e và `test:db` |
| 6 | Trạng thái trống; 375px | **PASS.** Nhật ký lọc "zzzkhongco" → "Không có dòng nhật ký nào khớp bộ lọc" (`kq-ra-soat-trong-nhatky-375.png`); Ngưỡng theo cặp (0 dòng) hiện "Chưa có cặp nào ghi đè ngưỡng". 375px, `scrollWidth = clientWidth` (không cuộn ngang): Nhật ký, Phân quyền (Vai trò, Ma trận quyền), Tài khoản, Đề nghị mua (3 tab) (`kq-ra-soat-m09-375.png`, `-f01c-vaitro-375.png`, `-f01c-matran-375.png`, `-f08b-canmua-375.png`). Bảng điều khiển trống: chưa dựng được (DB có dữ liệu), `NOT_RUN` |

- **Đã ghi lên DB demo:** không có dòng nghiệp vụ nào. Chỉ nhật ký đăng nhập `auth.login` (admin, demo_planner, demo_viewer, vài lần mỗi tài khoản, 28/10/2026) vào `sys_Audit_Log`, không dọn được.
- **Lỗi giao diện phát hiện:** không có. Lưu ý (không phải lỗi): ô ngày theo định dạng trình duyệt (`mm/dd/yyyy` trên máy này); tải lại trang (F5) mất phiên vì token chỉ ở bộ nhớ (đúng thiết kế).
- **Còn `NOT_RUN`:** mục 1 (bước Lưu, dự phóng đổi, dọn), mục 5 (409 hai phiên), hộp thoại ghi và Xem chi tiết ở nền tối, Bảng điều khiển trống.
- **Cách kiểm mục 1 và 5 (chủ dự án tự làm, dùng `demo_planner`; ghi tối thiểu, dọn ngay):**
  1. Mục 1: Kế hoạch giao, tuần 26/10/2026, lọc HG và 2300138 → "Đề xuất" → sửa ô T7 còn 10 → "Lưu kế hoạch" (thông báo lưu, có cảnh báo vượt PO thì vẫn lưu). Mở Vị thế → dòng HG · 2300138 → mục "Dự phóng tồn 28 ngày": lần giao 31/10 phải là 10 tấn (không còn 20,207), đường tồn đổi theo. Dọn: quay lại lưới, "Xóa" dòng đó, lưu lại; lưới tuần 26/10 trống như cũ (ghi thêm 2 dòng `delivery-plan.save` vào `sys_Audit_Log`, không dọn được).
  2. Mục 5: mở hai cửa sổ ẩn danh (hai phiên độc lập), cùng đăng nhập `demo_planner`, cùng mở Kế hoạch giao tuần 26/10, lọc HG và 2300138, bấm "Thêm dòng" (chọn PO HG/PO/000015088). Cửa sổ A: nhập T7 = 1 → Lưu (thành công). Cửa sổ B (chưa tải lại): nhập T7 = 2 → Lưu → phải hiện "Lưới đã được người khác lưu, tải lại" kèm nút "Tải lại lưới"; bấm nút → lưới có dòng của A (1 tấn). Dọn: ở một cửa sổ, "Xóa" dòng, lưu; tuần 26/10 trống.

## 3y. Rà soát chéo 28/10/2026 (nhánh `fix/ra-soat-cheo`)

Rà toàn bộ `dev` (G1–G10, quyền và phạm vi, phân trang, bảo mật, đối chiếu TRUY-VET-AC). Báo cáo đầy đủ: `docs/plans/RA-SOAT-CHEO-28-10.md`. Kết quả: 0 CRITICAL, 0 HIGH, 3 MEDIUM, 12 LOW; G1–G10 đạt; không đụng SP hay schema nên không cần `test:db`.
- **Đã sửa:** RS-01 (page tràn INT → 400), RS-02 và RS-07 (giới hạn đăng nhập, đổi mật khẩu chạy lần lượt theo khóa), RS-03 (`TRUST_PROXY` mặc định tắt), RS-04 (`npm audit fix` trong lock; còn 2 high của msal-node qua tedious, không có bản vá không --force, ghi nhận), RS-09, RS-14 (giao diện), RS-11 (số quyền ADMIN 21, TRUY-VET-AC).
- **Ghi nhận, không sửa:** RS-05, 06, 08, 10, 13, 15; RS-12 thành Q-052 (`PROPOSED`).
- **`NOT_RUN`:** `test:db` và giao diện với DB thật trong phiên này (không có thay đổi SP/giao diện lớn); RS-09, RS-14 chỉ kiểm bằng build client (client chưa có bộ test).

## 3z2. Health qua stored procedure (28/10/2026, nhánh `feat/health-qua-sp`)

Q-N02 (a) chốt: mọi câu SELECT đi qua SP. `/health` đổi từ câu `SELECT DB_NAME(), compatibility_level FROM sys.databases` (trong `DatabaseConnection.probe`, đã bỏ) sang `dbo.usp_System_Health` do `SqlHealthRepository` gọi qua `ProcedureService`. Hình dạng phản hồi và trạng thái UP/DOWN/NOT_RUN giữ nguyên; thêm lý do riêng khi chưa tạo SP (lỗi 2812, không lộ SQL). Rà SQL thô: trong `server/src` không còn câu SQL nào ngoài tên SP.
- Kiểm đã chạy: `npm run build`, `npm test` PASS (88 file, 2291 test, có `healthSqlContract.test.ts` mới).
- **Đã chạy trên DB thật (28/10/2026, chủ dự án):** tạo `usp_System_Health` lên `PremixTrack_V3`; kiểm nhanh `DbName = PremixTrack_V3`, `CompatibilityLevel = 150`; `npm run test:db` **PASS 238/238, 19 file**, gồm `health.db.test.ts` 3/3. Không còn `NOT_RUN` cho PR này.

## 3z. Chốt câu hỏi giảng viên 28/10/2026 (nhánh `chore/ghi-tra-loi-giang-vien`)

Chủ dự án chốt phương án nhóm; **chưa có trả lời của giảng viên**, mọi mục "chờ giảng viên xác nhận". Chỉ đổi tài liệu, không đổi mã, không chạy SQL.
- **Q-N02 (a)** (Q-053): mọi SELECT cũng qua SP, công thức ở `domain/` (G3). Q-002 → `CONFIRMED`: `/health` dùng SP `usp_System_Health`, SP do PR health (`feat/health-qua-sp`) thêm.
- **Q-N03 (a)** (Q-054): SQL Server 2022 mức 150; G10 giữ. **Q-N04 (a)** (Q-055): giữ gói `{ success, message, data, meta }`.
- **Q-N05: chưa chốt** (chủ dự án rà lại Q-012); giữ nguyên Q-012 và Q-N05.
- **Q-023:** giữ không phân trang, xác nhận lại 28/10. **R1 (a)** (Q-056): SheetJS bản mới từ CDN (`xlsx` 0.20.3). **R2 (b)** (Q-057): bỏ react-query; V3 cũng không cài `axios` (dùng `fetch`), nên R2 không còn hiệu lực, danh sách xin duyệt đã sửa theo thực tế.
- **Q-005 (b):** `/api/docs` luôn mở; `api-docs.view` giữ trong ma trận, không chặn trang (đặc tả 3.3, `roles-permissions.md` sửa; không đổi seed).
- **Q-006:** giao task deploy; mới **Q-058** (`NEEDS_CONFIRMATION`) liệt kê 7 điều thiếu cho deploy LXC 101 (`/opt/Premixtrac_V3`).
- **Docs sửa:** `open-questions.md`, `CAU-HOI-GUI-GIANG-VIEN.md`, `DANH-SACH-CONG-NGHE-XIN-DUYET.md`, đặc tả (3.3, 16.2), `roles-permissions.md`, mục này và mục 4. Số phiên bản đặc tả giữ nguyên vì chỉ ghi quyết định chờ xác nhận.

## 3z3. Refresh token HttpOnly, Q-012 Hybrid (01/11/2026, nhánh `feat/auth-refresh-token`)

Kế hoạch: `docs/plans/TASK-AUTH-REFRESH-plan.md` (4 chặng, mỗi chặng dừng chờ chủ dự án duyệt). Chủ dự án quyết định làm trước khi giảng viên trả lời Q-N05 (rủi ro sửa lại 1 đến 2 ngày).

| Chặng | Nội dung | Trạng thái |
|---|---|---|
| 0 | Tài liệu: `US-ALL-03` + `AC-ALL-03.1 → .6`, `TRUY-VET-AC.md` 3b, M01 v1.1, `FEATURE-01-auth.md`, đặc tả 5.1/11/GV-11/Q-N05/A6, `CAU-HOI-GUI-GIANG-VIEN.md`, `DANH-SACH-CONG-NGHE-XIN-DUYET.md`, `KE-HOACH-XAY-DUNG-LAI.md`, `SRS.md` (27 story, 101 AC) | `DONE`: chủ dự án duyệt 01/11/2026 (chưa commit) |
| 1 | CSDL: migration 006, `sys_Refresh_Token`, 4 SP, `test:db` | `DONE` 01/11/2026 (chờ chủ dự án duyệt để sang chặng 2). Chủ dự án chạy migration 006 và 4 SP lên `PremixTrack_V3` (`local-development.md` mục 22). `npm test` PASS 2336/2336; `npm run test:db` PASS 253/253, 1 bỏ qua (ca reuse ghi thật). Kiểm chỉ đọc sau khi chạy: bảng 8 cột, 5 ràng buộc (PK, UQ, FK, CK, DF), chỉ mục `IX_Refresh_User`, 4 SP, 0 dòng dữ liệu, G1 = 0 (so nhị phân), 26 bảng. Ca reuse ghi thật (`DB_TEST_ALLOW_COMMIT=1`, ngoại lệ G8, chủ dự án duyệt) PASS 16/16 ngày 01/11/2026, tự dọn, không sót dòng. Execution plan ước lượng (login test, SHOWPLAN, không thực thi): tra theo hash = Index Seek trên `UQ_Refresh_Hash`; thu hồi theo `UserID` đang Clustered Index Scan vì bảng rỗng, chưa kết luận, đo lại khi có dữ liệu (chặng 3). Không còn `NOT_RUN` ở chặng này. Bản sao lưu `/var/opt/mssql/backups/PremixTrack_V3_truoc_refresh_token.bak` đã xác nhận có thật bằng `xp_dirtree` (chủ dự án chạy, 01/11/2026). Chủ dự án duyệt chặng 1 ngày 01/11/2026 |
| 2 | API NestJS: `POST /auth/refresh`, cookie `pt_refresh` (`HttpOnly; SameSite=Strict; Path=/api/v1/auth`; Secure theo `COOKIE_SECURE`), `RefreshSessionService`, `SqlRefreshTokenRepository`, `JWT_EXPIRES_IN` mặc định `15m`, thu hồi khi đăng xuất, đổi mật khẩu, đặt lại mật khẩu, khóa tài khoản; nhật ký `auth.logout` | Soạn xong 01/11/2026, **chờ chủ dự án duyệt**, chưa commit. `npm run build` PASS, `npm test` PASS 2408/2408 (90 file; tăng 72 ca so với trước chặng), `oxlint` không cảnh báo mới. `tsc --noEmit` còn 1 lỗi có sẵn ở `delivery-plan.e2e.test.ts:268` (không thuộc task). `NOT_RUN`: kiểm bằng server + DB thật (curl / trình duyệt) vì chưa có giao diện dùng refresh (chặng 3) |
| 3 | Giao diện React: `api/sessionRefresh.ts` (single-flight, quyết định khi 401), `api/client.ts` (401 → refresh một lần rồi gửi lại, cả `apiDownload`), `authApi.refreshSession`, `AuthProvider` khôi phục phiên lúc mở trang (`loading`), `App.tsx` màn "Đang kiểm tra phiên đăng nhập…" | Soạn và kiểm xong 01/11/2026, **chờ chủ dự án duyệt**, chưa commit. `tsc -b` và `vite build` PASS; `npm test` PASS 2420/2420 (thêm `sessionRefresh.test.ts` 11 ca). **Kiểm bằng trình duyệt tích hợp của Claude** (Playwright MCP không kết nối được trong phiên này; kết quả tương đương, ảnh lưu `.jpg` thay `.png`), server dev chạy `JWT_EXPIRES_IN=1m` + DB `PremixTrack_V3` thật, tài khoản `demo_planner`: (1) F5 ở `/position` → đúng MỘT `POST /auth/refresh` 200 dù StrictMode chạy effect hai lần, vẫn ở `/position`; (2) sau hết hạn, bấm sang `/blocks` → 3 API cùng 401, **một** refresh 200, cả 3 gửi lại thành công, không về trang đăng nhập (`kq-refresh-tu-dong-het-han.jpg`); (3) đăng xuất rồi F5 → trang đăng nhập; (4) mở tab mới → vào thẳng (cùng cookie), hai tab cùng hết hạn rồi cùng refresh lần lượt đều thành công; (5) `document.cookie` rỗng, `localStorage`, `sessionStorage` rỗng; (6) 375×812 nền tối, 768×1024, 1280×800: 7 đến 8 màn hình không cuộn ngang (`kq-refresh-f5-375-toi.jpg`); (7) hai `refresh` song song cùng cookie → `[200, 401]` rồi cookie mới cũng 401 (xác nhận bẫy mà single-flight tránh). **Ca API thật bằng curl** (tài khoản `zz_rt_*` tự tạo, nhiều "máy" = nhiều file cookie): cờ cookie, xoay vòng, reuse, đăng xuất, đổi mật khẩu (máy khác mất phiên, phiên đang đổi có cookie mới), admin đặt lại mật khẩu, khóa và mở khóa (cookie cũ không sống lại), xóa tài khoản đã đăng nhập → 409, xóa tài khoản chưa đăng nhập → 204, không cookie, cookie rác: **31 PASS, 0 FAIL thật** (1 báo nhầm của script vì tên tài khoản thử chứa chữ "refresh"). DB (đọc): có nhật ký `auth.refresh.reuse` ×2, `auth.logout` ×2, `auth.change-password`, `user.lock`, `user.unlock`, `user.reset-password`, `user.create`, `user.delete`; không hash sai độ dài. **Sai sót ghi nhận:** lần báo "chặng 3 xong" đầu tiên chưa đúng vì 3 file client chưa được vá (lệnh bị mất khi build chuyển nền); phát hiện khi kiểm giao diện (dev server không phục vụ mã mới) và đã vá lại đủ. Tài khoản thử còn lại: `zz_rt_27379` (đã khóa; không xóa được vì đã có nhật ký, D3). **Kiểm bổ sung giao diện với `admin`** (chủ dự án cho phép đổi mật khẩu demo, 01/11/2026): hộp thoại "Đổi mật khẩu" đổi sang mật khẩu thử → hiện "Đã đổi mật khẩu", vẫn đăng nhập, F5 ở `/users` vẫn giữ phiên (cookie mới), phiên "máy khác" (curl) refresh → 401, mật khẩu cũ đăng nhập 401, mật khẩu mới 200 (`kq-doi-mat-khau-giao-dien.jpg`); màn Tài khoản: tạo `zz_ui_tao` → "Đã tạo tài khoản"; xóa `zz_ui_tao` (chưa đăng nhập) → "Đã xóa tài khoản"; xóa `zz_rt_27379` (đã có nhật ký) → hộp thoại 409 "đã có dữ liệu nên không xóa được… Nhật ký thao tác: 10 dòng" (`kq-xoa-tai-khoan-409-giao-dien.jpg`); sau đó đổi mật khẩu `admin` về như cũ và xác nhận (mật khẩu thử 401, mật khẩu gốc 200). Không `NOT_RUN` còn lại ở chặng này |
| 4 | `verify-change`, bàn giao, PR | `verify-change` chạy 01/11/2026: `npm run build`, `npm test` PASS 2420/2420 (91 file), `oxlint` chỉ 2 cảnh báo có sẵn (`suggestDeliveries.ts`), client `tsc -b` + `vite build` PASS, quét bí mật trong diff không có kết quả; `test:db` PASS 253/253 + ca reuse ghi thật 16/16 (chủ dự án chạy, trước khi sửa comment SP Rotate đã nạp lại và chạy lại). Mô tả PR soạn ở `docs/plans/_pr-body-auth-refresh.md` (bản nháp, **không commit**). **Chưa commit, chưa push, chưa mở PR** (chờ chủ dự án) |

**Đã merge:** [PR #49](https://github.com/425000218/PremixTrack_V3/pull/49), merge commit `48bc2e9`, 01/11/2026, CI xanh cả hai check (`verify-change` đạt, không còn `NOT_RUN`). Các dòng "chưa commit / chưa mở PR" ở bảng trên là trạng thái lúc làm, nay đã xong.

Ghi chú: Playwright MCP đã kết nối lại ở phiên này (công cụ `mcp__playwright__*` có mặt); chưa chạy kiểm giao diện nào (chặng 0 không đổi mã).

## 3z4. Giao diện song ngữ VI/EN, US-ALL-04 và US-ALL-05 (01 → 02/11/2026)

Kế hoạch: `docs/plans/TASK-I18N-plan.md`; Gói module `docs/modules/M12-giao-dien-da-ngon-ngu.md`; quyết định `Q-059` (chủ dự án chốt 01/11/2026): tự viết bằng Context + từ điển có kiểu (không thêm thư viện), `localStorage` đúng hai khóa `premixtrack_language` và `premixtrack_theme`, lỗi do server và dữ liệu danh mục giữ nguyên tiếng Việt, một quy ước số `1,234.5` và ngày giờ `dd/MM/yyyy HH:mm` theo `APP_TIMEZONE`. Mỗi task do một phiên con làm trong worktree riêng, sau đó một subagent QA kiểm giao diện thật (không sửa mã).

| Task | Nội dung | Trạng thái |
|---|---|---|
| T0 | Story `US-ALL-04` (8 AC), `US-ALL-05` (7 AC), M12, Q-059, kế hoạch | `DONE`: [PR #50](https://github.com/425000218/PremixTrack_V3/pull/50), merge commit `b1064c3` |
| T1 | Hạ tầng: `client/src/i18n/` (storage, format, Provider, từ điển chia theo module), nút VI/EN ở Header và Đăng nhập, dịch auth/layout/ui/api, 4 file test mới, nới `clientTokenStorage` đúng hai khóa. Danh sách miễn trừ ban đầu 1.029 dòng (T2 429, T3 600) | `DONE`: [PR #51](https://github.com/425000218/PremixTrack_V3/pull/51), merge commit `429c01e`; `npm test` 2584. Kiểm đăng nhập thật bởi phiên điều phối: sai mật khẩu giữ lỗi tiếng Việt ở EN, F5 giữ EN, `localStorage` một khóa |
| T3 | Nhóm quản trị: catalog, imports, blocks, transfers, users, roles, audit, data-freshness, home, health (10 từ điển); `localizeApiMessage` ở `api/client.ts` (dịch lỗi do client sinh khi hiển thị); ẩn dòng "rỗng" khi API lỗi | `DONE`: [PR #52](https://github.com/425000218/PremixTrack_V3/pull/52), merge commit `e232a90`; `npm test` 2575. QA subagent trên trình duyệt thật: bố cục 3 độ rộng, 403/409/tắt server, đổi ngôn ngữ giữa chừng, số và ngày PASS. Miễn trừ còn một mục có lý do: `'Ngoài premix'` (giá trị CHECK) |
| T2 | Nhóm vị thế: dashboard, position, delivery-plans, purchase-requests (4 từ điển); số ít/số nhiều tiếng Anh (`i18nPlural.test.ts`) | `DONE`: [PR #53](https://github.com/425000218/PremixTrack_V3/pull/53), merge commit `0f2d666`; `npm test` 2583+. QA subagent: số liệu Vị thế, Dashboard, Đề nghị mua khớp API ở VI và EN, 0 request khi đổi ngôn ngữ, 403 theo phạm vi nhà máy, 409, tắt server, 401 PASS |
| T4 | Nút sáng/tối ba trạng thái (`client/src/theme/`), `client/public/theme-init.js` nạp sớm chống nháy, cụm nút `UtilityCluster` (VI/EN + chủ đề), menu 375px còn 2 hàng, `@custom-variant dark`, sửa tương phản | `DONE`: [PR #54](https://github.com/425000218/PremixTrack_V3/pull/54), merge commit `b18cf14`, 02/11/2026; `npm test` 2641. QA độc lập (subagent, tự đo): không nháy khi F5 (lớp `dark` có trước khi React mount), Theo máy/ghi đè đúng, `localStorage` chỉ hai khóa, giá trị hỏng → Theo máy, Header 113 px (2 hàng) ở 375px cho 4 vai trò × VI/EN × sáng/tối, đủ 12/9/7/7 mục, không cuộn ngang, giữ trạng thái khi đổi chủ đề/ngôn ngữ (0 request thừa). Không lỗi chặn |

Sửa tương phản từ QA T4 (nhánh `chore/sua-tuong-phan`, 02/11/2026): (1) nút đang chọn của `LanguageSwitch` và `ThemeToggle` đổi `bg-sky-600` → `bg-sky-700` (4,02:1 → khoảng 5,9:1); (2) ô "–" ma trận quyền (`RolesPage.tsx`) đổi sang `text-slate-500 dark:text-slate-400` (Tối 3,74:1 → khoảng 6,7:1; Sáng 2,6:1 → khoảng 4,8:1). `tsc -b` sạch, `npm test` 2641/2641. Chưa đo lại bằng trình duyệt (`NOT_RUN`: chỉ đổi lớp màu, giá trị tính theo bảng màu Tailwind). Việc nhỏ còn lại (từ QA T4, mức thấp, chưa có PR): (3) `LoginPage.tsx:30` hiện lỗi server nguyên văn tiếng Việt ở EN (đúng AC-ALL-04.4, chỉ xấu); (4) giá trị `premixtrack_theme` hỏng không bị ghi đè (chỉ cosmetic). Tương phản có sẵn trước PR (không do i18n): `text-slate-500` không cặp `dark:` (`DeliveryPlanPage.tsx` dòng 406, 407, 417; `HealthCard.tsx:78`; `ConfigTab.tsx:109`; `PositionDetailPage.tsx:87`; nhãn Kho đi/đến ở chi tiết điều chuyển), placeholder ô tìm ở Sáng 3,41, badge "Cân đối" 4,29, legend biểu đồ dự phóng, viền ô nhập dưới 3:1.

`NOT_RUN` còn lại: Kế hoạch giao có nháp + đổi chủ đề (tuần này không có dữ liệu kế hoạch), EN + Sáng ở toàn bộ màn (QA T4 chỉ đo menu và route-level), tắt hẳn server (dùng chặn request), xem mắt bố cục 375/768 bằng ảnh (chỉ đo DOM), xuất Excel (cần phép tải file), phân trang 50 và Tất cả ở mọi danh sách, xem trước nạp file (repo không có `.xlsx` mẫu), 401 với thông báo hết phiên ở nhóm T3 (token sống 15 phút).

Vấn đề còn lại, không làm trong T0 → T3 (quyết định của phiên điều phối): nhãn lọc "Category" giữ nguyên (thuật ngữ dữ liệu); Thử lại ở Kế hoạch giao chưa nạp lại ba ô lọc; dialog đổi trạng thái đề nghị mua giữ lỗi cũ sau khi đổi radio, danh sách không tự tải lại sau 409; lỗi 500 hiện tiếng Việt ở EN; nháp lưới kế hoạch mất khi chuyển trang (không lưu bền theo thiết kế); `<title>` tĩnh trong `index.html` còn tiếng Việt thoáng qua trước khi mount.

Dữ liệu thật do QA ghi vào `PremixTrack_V3`: tài khoản thử `zz_i18n_qa1` (VIEWER, đã khóa), đề nghị mua `PR261102-001` (đã CANCELLED), một dòng cần mua BD2/3300680 (đã Dropped), cùng các dòng nhật ký audit. Các bảng này chỉ thêm dòng nên không dọn được. Cùng với `zz_rt_27379` (mục 3z3), đây là các bản ghi thử còn trong DB.

## 3z5. Nhận diện thương hiệu LHU, giao diện phẳng, sidebar (03/11/2026)

Yêu cầu chủ dự án (03/11/2026): màu theo logo ĐH Lạc Hồng, ba màu chính đặc (không gradient) đỏ `#8D1D41`, vàng `#DFB240`, xanh `#274F9D`; chế độ tối cùng ba sắc `#E5738F`, `#DFB240`, `#8FAEEA`; nền `#FFFFFF` và `#101826`; chữ `#1E2A3F` (sáng), `#E6EBF5` (tối); không dùng đen `#000`; font Roboto; logo LHU ở header trên nền trắng; phẳng (radius 4px, không bo lớn, không bóng nặng, không gradient). Làm theo mốc, mỗi mốc chủ dự án duyệt rồi mới sang mốc sau. Đặc tả mục 9 đã chốt "giao diện Tailwind 4" từ 10/10/2026; phần màu, font, sidebar là yêu cầu mới, cần story và AC trước khi code (Definition of Ready).

Quyết định đã chốt 03/11/2026 (chủ dự án): (1) Tailwind 4 + component tự viết trong `client/src/ui/`; **không** dùng Ant Design (thư viện mới, ngoài danh sách đã duyệt, vênh với phong cách phẳng, nặng bundle), không cài skill UI/UX ngoài; (2) Roboto **tự lưu** trong `client/public/fonts` (không thêm thư viện, chạy được ở mạng nội bộ); (3) điều hướng **sidebar** theo bản FE (chỉ đọc `PremixTrack-FE/src/components/Sidebar.tsx` lấy ý tưởng): header trắng có logo, sidebar trái theo quyền, ngăn kéo ở 375px; (4) màu thiết kế **hai tầng** để đổi ba màu chính sau này chỉ sửa một file: tầng gốc 6 giá trị (3 sáng + 3 tối) và tầng vai trò (`primary`, `accent`, `highlight`, `surface`, `fg`, `line`…) trong `client/src/theme/brand.css`; mặc định xanh = `primary`, đỏ = `accent`, vàng = `highlight` (chỉ làm nền kèm chữ tối), đổi vai chỉ sửa một dòng ánh xạ; component và trang chỉ dùng tên vai trò, test tĩnh chặn mã màu cố định ngoài `brand.css`; (5) badge mức cảnh báo chỉ dùng ba màu thương hiệu + xám, phân biệt bằng nhãn chữ và biểu tượng; (6) header tối, logo trong ô trắng.

Quyết định bổ sung 03/11/2026 (chủ dự án duyệt PR #57): (a) Roboto: chủ dự án **duyệt một lệnh tải** từ nguồn chính thức, M1 soạn lệnh (3 file woff2 400/500/700 có tiếng Việt, giấy phép Apache-2.0), chủ dự án chạy; không thêm thư viện vào `package.json`; (b) Header 1 hàng ở 375px: đưa cụm VI/EN + sáng/tối vào **menu tài khoản dưới 768px** (đổi phần "cụm ở Header" của `AC-ALL-05.6`), Header chỉ còn nút menu, logo, nút tài khoản; (c) biểu tượng sidebar: **SVG tự viết** (không cài `lucide-react`); (d) badge mức cảnh báo chỉ dùng ba màu thương hiệu + xám, phân biệt bằng nhãn chữ và biểu tượng, mapping duyệt lại bằng ảnh ở M3; (e) header tối, logo trong ô nền trắng. Các điểm còn lại ở mục 9 của kế hoạch giữ mặc định (nhóm menu có tiêu đề, màu trung tính phụ tính bằng `color-mix` rồi duyệt ở M1, màu ngữ nghĩa lỗi/cảnh báo/thành công/thông tin giữ nguyên, bóng thay bằng viền, nút tài khoản vuông 4px, điểm gãy 1024/768, `/home` giữ thứ tự hiện tại).

Điểm kỹ thuật cần nhớ (đã đo 03/11/2026): Tailwind 4 cấu hình bằng `@theme` trong CSS, không dùng `tailwind.config.js`; vàng `#DFB240` trên trắng chỉ 1,98:1 (không làm chữ, không làm nền chữ trắng; chữ `#1E2A3F` trên vàng 7,26:1); chữ trắng trên `#8FAEEA` 2,23:1 (dùng chữ nền tối `#101826` 7,97:1); đỏ và xanh trên trắng 8,81 và 7,80. Hiện có 417 chỗ `slate-*`, 67 `sky-*`, 215 màu trạng thái, 13 bo góc lớn, 5 bóng, 0 gradient: M1 ghi đè bảng màu `sky`/`slate` bằng `@theme` để đổi cả ứng dụng, M4 dọn dần sang token vai trò. Giữ nguyên cơ chế sáng/tối của T4 (lớp `dark`, `theme-init.js`, đúng hai khóa `localStorage`; `premixtrack_theme` không đổi), logo ở chế độ tối đặt trong ô nền trắng, và mọi test i18n, `noHardcodedVietnamese`.

| Mốc | Nội dung | Trạng thái |
|---|---|---|
| M0 | Tài liệu: `US-ALL-06` + AC, Gói module M13, đặc tả mục 9, Q-060, kế hoạch `docs/plans/TASK-UI-BRAND-plan.md` | `DONE`: [PR #57](https://github.com/425000218/PremixTrack_V3/pull/57), merge commit `fbc3f19`, 03/11/2026, CI xanh; `US-ALL-06` (`AC-ALL-06.1 → .13`), `US-ALL-07` (`AC-ALL-07.1 → .12`), M13, Q-060, đặc tả 1.3.3, `TRUY-VET-AC` mục 3d (25 dòng `CHƯA LÀM`), `UF-16`. Chỉ tài liệu |
| M1 | `brand.css`, `@theme`, Roboto tự lưu, ghi đè `sky`/`slate`, test tĩnh (không hex ngoài `brand.css`, không gradient, không bóng nặng, radius ≤ 4px) | `DONE`: [PR #58](https://github.com/425000218/PremixTrack_V3/pull/58), merge commit `58bd2a1`, 03/11/2026, CI xanh; `brand.css` hai tầng, Roboto tự lưu (giấy phép **SIL OFL 1.1**, không phải Apache-2.0), `brandTokens.test.ts` 32 ca, tổng 2673 test; ma trận 180 ô trên trình duyệt thật. Bàn giao tương phản chưa đạt (Sáng 5, Tối 2) cho M3/M4: Dashboard "Cân đối" 4,29 và "Không nhu cầu" 4,38 (opacity-80); chi tiết vị thế `text-amber-600` 3,20; Kế hoạch giao `text-slate-500` thiếu `dark:` 2,40 (Tối); chi tiết điều chuyển "Kho đi" 2,65 (Tối). Màu trung tính phụ (chữ phụ 70% ink, viền 15%, nền nhạt 4%/6%, hover 85%) chủ dự án duyệt cùng PR |
| M2 | Khung: header + logo LHU, sidebar (ngăn kéo ở 375px), cụm VI/EN + sáng/tối | `DONE`: [PR #59](https://github.com/425000218/PremixTrack_V3/pull/59), merge commit `74a9b89`, 03/11/2026, CI xanh; theo ảnh trang LHU: thanh tiện ích xanh (≥ 768px, 36px) chứa VI/EN + sáng/tối, header trắng (Sáng) / tối (Tối) cao 56px một hàng ở 375px, sidebar 240/56px + ngăn kéo < 768px, 12 biểu tượng SVG tự viết, `SectionTitle` (minh họa ở `/home`), ô vàng nhỏ ở mục đang chọn; `AC-ALL-07` mở rộng, `AC-ALL-05.6` siết; 2692 test; QA độc lập hai vòng đạt. Việc chuyển sang M3/M4: logo cần SVG/PNG nền trong suốt (webp hiện có lề trắng, chữ nhỏ); nút Đổi mật khẩu còn `slate-*`; hai thẻ `shadow` ở `/home`; badge Dashboard Tối còn màu cũ; `UtilityCluster` còn `slate-`/`sky-`/`text-white`; menu tài khoản kiểu disclosure (chưa `role=menu`); hộp Đổi mật khẩu chưa đóng bằng Esc; chữ "Apache-2.0" còn ở đặc tả dòng 781 và `TASK-UI-BRAND-plan.md` dòng 31 (sửa đặc tả cần duyệt); nhóm menu "Điều chuyển" đang ở Dữ liệu (chờ chủ dự án chọn) |
| M3 | Component: nút, badge cảnh báo, bảng, thẻ, input, dialog theo token | `DONE`: [PR #60](https://github.com/425000218/PremixTrack_V3/pull/60), merge commit `5f4edac`, 03/11/2026, CI xanh; `Button`/`Field`/`Input`/`Card`/`DataTable`/`Dialog`/`LevelBadge` theo token, vai `primary-soft`/`primary-tint`, `LoginPage` sang `ui/`, Dialog có nút × + khóa cuộn + Esc chỉ đóng hộp trên cùng (bấm lớp phủ không đóng, có chủ ý), nút danger giữ đỏ ngữ nghĩa `#B91C1C`; `AC-ALL-06.14/.15`, `07.14`; 2719 test; QA độc lập hai vòng đạt; mapping badge 5 mức chủ dự án duyệt. Việc chuyển M4: bản đồ nhiệt và ô tổng quan Dashboard chưa có biểu tượng; tab/chip dưới 40px ở 375px; form lọc và hộp Tạo tài khoản chưa dùng `Field`; ~334 chỗ `slate-`, ~57 `sky-`, 5 bo góc lớn, `DashboardPage`/`DeliveryPlanPage`/`positionUi`/`ProjectionSection`/`TransferDetailPage` còn màu cũ; thanh tiêu đề Dialog chưa sticky (× ra khỏi tầm nhìn ở viewport rất thấp); `LoginPage` chỉ gắn lỗi ô mật khẩu khi trống tên đăng nhập; thông báo lỗi đăng nhập luôn tiếng Việt; dữ liệu demo `zz_rt_27379` mojibake |
| M4a | Nhóm trang vị thế (Dashboard, Vị thế, Tồn bị khóa, Kế hoạch giao, Đề nghị mua, Điều chuyển) sang token và component | `DONE`: [PR #61](https://github.com/425000218/PremixTrack_V3/pull/61), merge commit `6d1f7a6`, 04/11/2026, CI xanh; 17 file về 0 lớp màu thô, `PageHeader` mới, biểu tượng mức ở ô tổng quan/bản đồ nhiệt/chú giải, vùng chạm ≥ 40px ở 375px (kể cả liên kết trong ô bảng), Dialog sticky ×, "Điều chuyển" chuyển sang nhóm Kế hoạch (chủ dự án duyệt 04/11); `AC-ALL-06.16/.17`, `07.15`; 2727 test; QA độc lập đạt. Ghi chú: badge Nguy cấp ở Tối là hồng nhạt `#E5738F` chữ tối (6,08:1); route "Tài khoản của tôi" không phải `/account` (kiểm ở M4b); dữ liệu thử `zz_rt_27379`, `zz_i18n_qa1`, `PR261102-001` chủ dự án cho GIỮ cho các lần test sau (dọn trước khi mở công khai) |
| M4b | Nhóm trang quản trị (Tài khoản, Phân quyền, Nhật ký, Danh mục, Nạp dữ liệu, Tài khoản của tôi) sang token và component + QA tổng sáng/tối × VI/EN × 3 độ rộng, đo tương phản | `DONE`: [PR #63](https://github.com/425000218/PremixTrack_V3/pull/63), merge commit `caa7e84`, 04/11/2026, CI xanh; `ui/Tabs`, `StatusChip`, ma trận phân quyền có nhãn ngoài màu, toàn `client/src` về 0 lớp màu thô, tiêu đề tab EN đặt sớm bằng `theme-init.js` (nới test "một khóa" thành "hai khóa"); `AC-ALL-06.x`/`07.x` mục 3i; 2738 test; QA độc lập (ADMIN/PLANNER) đạt. Phiên con từng chạy chỉ `tests/unit` (2220 ca) báo thiếu: bài học, báo cáo luôn chạy `npm test` đầy đủ như CI |
| Logo | Thay logo LHU mới (PNG trong suốt, bản trắng cho nền tối), bỏ ô nền trắng đỡ logo; nhánh `feat/b29-thay-logo-lhu` | `DONE`: [PR #62](https://github.com/425000218/PremixTrack_V3/pull/62), merge commit `a9cb2db`, 04/11/2026, CI xanh; 4 PNG khớp SHA-256 nguồn, `BrandLogo` chọn bản theo chủ đề (tải một bản mỗi lần), vai `--logo-bg` bị xóa, webp cũ xóa; QA độc lập đạt; thư mục nguồn `docs/references/logo-lhu` KHÔNG commit (rà quyền dùng logo trường khi chuyển public) |
| QA tổng cuối | Ma trận quyền × giao diện × logo × khung × hiệu năng trên `dev` `caa7e84` | `DONE` 04/11/2026: không lỗi cao/trung bình; 2738 test, 0 skip; bundle `index.js` 594,5 kB (gzip 165,8 kB), CSS 33,8 kB, font Roboto 9 file; tải trang ~150–170 ms (dev). Chưa kiểm: ảnh theo danh sách, lọc Dashboard/nhà máy, phân trang từng bảng quản trị, FACTORY đủ 4 tổ hợp, chi tiết vị thế/điều chuyển ở 768/375, khóa cuộn drawer (để nghiệm thu 10–18/11). Việc nhỏ còn: cột Thao tác bảng Tài khoản bị cắt ở 1280, nhãn "Category" tiếng Anh ở VI, nút × dialog 32px ở desktop, form đăng nhập dịch ~16px khi đổi chủ đề (logo chênh cao), giá trị "Premix"/"Ngoài premix" và tên nhóm vật tư là dữ liệu tiếng Việt ở EN → sửa ở PR `chore/ui-sau-qa` |

Lịch: M0 03/11; M1 03–04/11; M2 04–05/11; M3 05–06/11; M4 06–08/11; đệm và đóng băng code 09/11 (sau đó dời sang 20/11/2026, chủ dự án chốt 05/11). Nếu trễ, cắt từ cuối: M4 chỉ làm các màn dùng nhiều (Vị thế, Dashboard, Kế hoạch giao, Đề nghị mua, Danh mục), còn lại ghi vào "việc nhỏ"; không cắt test và QA. Mỗi mốc: một phiên con, một PR, một subagent QA trên trình duyệt thật (không sửa mã), chủ dự án duyệt và push (bộ kiểm quyền hay chặn push từ phiên con), phiên điều phối merge khi CI xanh theo lời duyệt rồi ghi mục này.

Cần chủ dự án cung cấp: file logo gốc (SVG hoặc PNG nền trong suốt) nếu có; hiện chỉ có hai ảnh webp (bản ngang, bản dọc) gửi trong chat. Khi chuyển repo sang public (sau khi nộp), rà quyền dùng logo trường (mục 3, "Khi chuyển public").

## 3z6. Triển khai LXC 101: tiến độ (04/11/2026)

Chi tiết từng bước, lý do, lỗi gặp: `docs/operations/nhat-ky-trien-khai-lxc101.md` (nguồn cho báo cáo); kế hoạch: `docs/operations/deploy.md`.

- **Đã merge:** Deploy 1 (server phục vụ giao diện qua `WEB_DIST_DIR`, PR #65, `cbe4b1f`); Deploy 2 (Dockerfile, `docker-compose.yml`, `.dockerignore`, `.gitattributes`, workflow `docker-build-check.yml` chạy trên GitHub, PR #66, `308c3f8`). Deploy 3+4 (workflow `deploy.yml` chạy tay + tài liệu): PR của task này.
- **Quyết định chủ dự án (04/11):** cổng host 3003:3000; thư mục chạy `/opt/premixtrack_v3`; thư mục import `/opt/DataImport_premixtrack_v3` gắn vào `/app/storage_data` (`IMPORT_RAW_DIR=/app/storage_data/imports`); không cần thư mục export (file Excel đề nghị mua tạo trong bộ nhớ; thư mục `/opt/DataExport_premixtrack_v3` đã tạo nhưng không dùng); hostname `premixv3.dangbacnam.site`; kiểm Docker bằng job GitHub vì máy dev không có Docker/WSL; SQL login ứng dụng `premixtrack_v3_app`.
- **Đã làm trên LXC 101 (chủ dự án chạy, điều phối chỉ soạn lệnh):** dọn Docker Build Cache (lấy lại khoảng 7,5 GB); tạo ba thư mục V3; tạo user `runnerv3` (uid 1300, nhóm `docker`; runner FE chạy bằng root nên V3 dùng user riêng, uid cố định để không trùng 1001); cài và đăng ký runner `lxc101-v3`, nhãn `premixtrack-v3`, dịch vụ chạy, GitHub báo online; tạo `/opt/premixtrack_v3/.env` (quyền 600, chủ `runnerv3`, đủ 13 biến, không có `DB_TEST_*`, `DB_READONLY_*`).
- **Đã xong thêm (04 → 05/11/2026, nhật ký mục 12–20):** `deploy.yml` chạy lần đầu, health UP; kiểm DB LXC 102 (74 SP khớp repo, 17 TVP, compat 150, `premixtrack_v3_app` chỉ CONNECT + EXECUTE); `admin` đổi mật khẩu, `demo_*` khóa; Cloudflare Tunnel + Access cho `premixv3.dangbacnam.site`; `TRUST_PROXY=1` đúng; RAM khoảng 136–140 MiB trên 1 GiB (giữ `mem_limit` 1024m tới hết nghiệm thu); nạp thử mock hai ngày chốt 26/10 và 27/10 qua giao diện, 0 lỗi; 05/11 deploy bản `63dcdb6` (PR #68).
- **Deploy 3–6 (05 → 06/11/2026, nhật ký mục 21):** run 41954410696 (`6fef740`, PR #69, #70), run 41984060473 (`63837b3`, PR #71, #74), run 42013363386 (`bbf6a5c`, PR #72, #73) và bản `83e637c` (PR #75, `/api/docs` bắt Basic Auth); mỗi lần khoảng 1 phút, xanh, `:prev` gắn, health UP.
- **Còn lại (chủ dự án):** `mem_limit` GIỮ 1024m (bỏ việc hạ 512m); `demo_planner/factory/viewer` đang HOẠT ĐỘNG với mật khẩu test để nghiệm thu, `FULL` là tài khoản test đủ quyền do chủ dự án tạo; **khóa hoặc đổi mật khẩu cả bốn trước khi mở cho người ngoài** (chủ dự án báo đã làm xong 08/11/2026); dọn dữ liệu thử (`zz_rt_27379`, `zz_i18n_qa1` giữ khóa vì không xóa cứng được; `PR261102-001` và `PR261105-001/002/003` CANCELLED; mock ngày chốt 26 và 27/10, lần nạp #5510–#5519, vì dev và prod dùng chung DB) bằng lệnh soạn sẵn, sao lưu trước, duyệt từng lệnh; thu hồi token GitHub classic `LXC101`, `GitRepo` (chủ dự án tự làm).


## 3z7. Đợt UI/UX 04 → 05/11/2026: Vị thế, Kế hoạch giao, Đề nghị mua

Chủ dự án chốt 04/11/2026 ba luồng theo Q-060 (không cài skill UI ngoài, không thư viện UI, giữ màu `primary`, font Roboto, logo, phẳng radius 4px):

| Luồng | Nội dung | Trạng thái |
|---|---|---|
| Kế hoạch giao | Q-062: lọc NCC và ô Tìm chỉ ẩn dòng, Lưu gửi đủ dòng của phạm vi; lưới sticky, thanh lọc gọn; không đổi API, SP, schema | `DONE`: [PR #68](https://github.com/425000218/PremixTrack_V3/pull/68), merge commit `63dcdb6`, 05/11/2026, đã deploy. `NOT_RUN`: chủ đề sáng, 375px (dòng AC-SUP-06.5 của `TRUY-VET-AC.md`). Sau đó sửa nút Xóa và banner: [PR #74](https://github.com/425000218/PremixTrack_V3/pull/74) |
| Vị thế | Bấm cả dòng mở panel trượt phải như FE; tạo `client/src/ui/Drawer.tsx` dùng chung (phiên `ui-vi-the`) | `DONE`: [PR #71](https://github.com/425000218/PremixTrack_V3/pull/71), đã deploy 05/11 |
| Đề nghị mua | Panel/Drawer cho màn Đề nghị mua (phiên `ui-de-nghi-mua`) | Hộp xác nhận và cột hành động: `DONE` ([PR #72](https://github.com/425000218/PremixTrack_V3/pull/72)). Panel chi tiết + chọn nhiều dòng (`ui-de-nghi-mua`): chờ chủ dự án xác nhận mở phiên |

Q-061 (ghi chú tự do vào TO ở Vị thế): ngoài đặc tả (non-goals 2.3, G6); chủ dự án chọn (a) chỉ thêm ô chọn nhà máy lọc bảng TO, hay (b) thêm ghi chú (đổi đặc tả, schema, quyền).

Bổ sung 05 → 06/11/2026: PR #73 (thông báo Khóa hàng VI, số kg), PR #74 (lưới Kế hoạch giao: nút Xóa, banner), PR #75 (menu link `/api/docs`, bắt Basic Auth bằng tài khoản app, quyền `api-docs.view` cho ADMIN và FULL; test localhost: không mật khẩu 401, `demo_*` 403, FULL 200, tài khoản khóa 401). Lỗi 7 (PO "Ngày tạo" hiện Delivery date): giữ theo FE, Q-063 `CONFIRMED`. Q-062 `CONFIRMED`. Mốc đóng băng code dời 09/11 → 20/11/2026.

**Cập nhật 08/11/2026 (mục 3z8):** đã xử lý các nợ UI sau: bảng Vị thế/Gợi ý cuộn ngang (cột tự chọn, gộp ô, bề ngang giãn đủ), panel Vị thế lặp "Tồn khả dụng", nhiều thao tác nền tối và 375px đã kiểm lại ở khung mới. Phần dưới là danh sách gốc ngày 06/11, chỉ còn lại các mục chưa nhắc ở 3z8.

**Nợ UI còn lại (chưa giao ai):** tab Gợi ý của Đề nghị mua tràn ngang ở 1536px; tên nguyên liệu bị cắt trong lưới Kế hoạch giao; panel Vị thế lặp "Tồn khả dụng"; bảng Vị thế cuộn ngang ở 1536px; chưa kiểm 375px và nền tối cho các màn mới; ô ngày hiện mm/dd/yyyy; tab Nguyên liệu cuộn ngang ở 1239px. **Nợ kỹ thuật:** lỗi `tsc` cũ ở `server/tests/e2e/delivery-plan.e2e.test.ts:268`; chưa kiểm execution plan cho `usp_Position_LoadSnapshot` và truy vấn UserID của `sys_Refresh_Token`; câu giấy phép Roboto trong đặc tả (~dòng 781) ghi Apache-2.0, đúng là SIL OFL 1.1 (chờ chủ dự án duyệt sửa).

## 3z8. Đợt 06 → 08/11/2026: khung giao diện mới, cột Vị thế, "PO chưa giao", file chốt dự báo (PR #76 → #109)

Mọi PR dưới đây đã merge vào `dev`, CI xanh. Production (LXC 101) đang chạy `dev` `c0f101e` (run 42840826425, 10/11/2026; `:prev` = `ccd5028`). Mỗi PR do một phiên con làm; điều phối kiểm lại trên bản dựng thật (DB thật, chỉ đọc) trước khi merge.

| Nhóm | PR (merge commit) | Nội dung |
|---|---|---|
| Tài liệu, lọc TO | #76 (`245c363`), #77 (`001859e`) | Hạn nộp 25/11, nghiệm thu 21–23/11, Q-061 chốt (a), Q-063; ô "Lọc theo kho đi" cho bảng TO ở chi tiết cặp |
| Bảng Vị thế, Gợi ý | #78 (`b6c52f3`), #79 (`a6868e9`), #80 (`205230f`), #81 (`9f84c14`), #82 (`57c45af`) | Bỏ lặp "Tồn khả dụng" ở chi tiết; bộ chọn và sắp xếp cột (`premixtrack_cols:<user>:<table>`); ô Mã NL gộp tên + nhà máy, Khóa gộp vào ô SOH (chữ đỏ khi > 0), cờ tối đa 2 dòng, dòng ≤ 54px; vùng nội dung và bảng giãn hết bề ngang |
| Khung giao diện | #83 (`366f671`), #84 (`39e52c2`), #85 (`6909210`), #86 (`c2b2d7b`), #87 (`b5542f9`) | Thanh bên 3 trạng thái (mở 256px, dải biểu tượng 80px, ẩn; nhớ theo người dùng); thanh trên gộp 52px có breadcrumb và menu người dùng; thẻ lọc gọn + dải thẻ mức nhấp được ở Vị thế; bộ lọc gập ở mobile; "Tài liệu API" chuyển vào menu người dùng (quyền `api-docs.view`). Khung tham chiếu: chỉ lấy kết cấu từ `premix.dangbacnam.site`, màu giữ ba màu LHU; **không** làm ô tìm nhanh Ctrl K, toàn màn hình, Xuất Excel (ngoài đặc tả G6) |
| Thuật ngữ, cột mới | #88 (`ebee3fc`), #89 (`839d92e`), #90 (`f75e366`) | Đổi "PO đang về" → **"PO chưa giao"** toàn dự án (chỉ nhãn, BR-19b và BR-25a giữ cách tính; "Đi đường" là cột TO riêng); thêm cột Ngày được bảo vệ, Cần hàng về trước, Đặt muộn nhất, Tiêu hao tháng trước, Tiêu hao MTD, Dự báo tháng (#89), Ngưỡng % (BR-54) và Lịch giao 7N (#90). 18 cột trong bộ chọn, mặc định ẩn các cột phụ |
| File chốt dự báo | #91 (`2c2b66f`), #92 (`4bd53be`), #93 (`98b2307`), #95 (`10c91d1`) | BR-55 → BR-57 thay BR-14: chọn dự báo theo **nhà máy** (version có `VersionDate` lớn nhất ≤ ngày chốt, hoặc file chốt do người dùng chọn có ngày hiệu lực); file một nhà máy chỉ thay nhà máy đó; bảng `cfg_Forecast_Selection` (migration 007), 3 SP mới `usp_Forecast_*`, sửa `usp_Import_Forecast`, `usp_Position_LoadSnapshot` (15 tập, **giữ tạm hai cột dự báo cũ ở tập 2 để mã cũ chạy**); API `GET /imports/forecast/versions`, `selections`, `PUT /imports/forecast/selection` (`import.view` / `import.run`, phạm vi ALL); tab Forecast ở Nạp dữ liệu |
| Phân quyền | #94 (`a70cdad`) | **ADMIN luôn đủ mọi quyền (31)** tính trong code (BR-58, thay bộ 21 quyền của Q2; Q-076); các vai trò khác vẫn chọn quyền ở màn Phân quyền. Migration 008 (thêm 10 dòng `sys_Role_Permission` cho ADMIN) **chưa chạy, tùy chọn** |
| Nợ kỹ thuật, khung các màn còn lại, dự báo cuối | #97 (`5b0693f`), #98 (`e653056`), #99 (`63ee07d`), #100 (`3db4843`) | #97: ca test CRLF AC-SUP-07.6 và kiểu `line()` ở e2e kế hoạch giao (ô ngày `mm/dd/yyyy` do trình duyệt quyết định, ghi giới hạn); #98: bỏ `OUTER APPLY` và hai cột dự báo cũ ở `usp_Position_LoadSnapshot` (FC-DROP-OLD-COLS), xem trước file Forecast nêu nhà máy trong file và số dòng sẽ thay (`usp_Forecast_PreviewReplace`, Q-077 CONFIRMED, AC-SUP-03.4); #99: khung mới cho Đề nghị mua (thẻ lọc gọn, bảng Gợi ý hết tràn ngang, vùng chạm ≥ 40px ở 375px); #100: khung mới cho Kế hoạch giao, Tồn bị khóa, Điều chuyển (`FilterCard`, bộ chọn cột, tên nguyên liệu hiện đủ ở lưới tuần) |
| Dọn, vá lớp, khung cố định | #101 (`993b2eb`), #102 (`e72395a`), #103 (`3321cf6`), #104 (`b91e14a`), #105 (`fb2c11a`), #106 (`161ccaa`), #107 (`ccd5028`), #108 (`859b034`), #109 (`c0f101e`) | #101: tiến độ và giấy phép Roboto (SIL OFL 1.1, đặc tả 1.3.4); #103: panel chi tiết và menu ⋯ ở Đề nghị mua, hết tràn ngang ở 375px, chọn file chốt theo nhóm nhà máy; #104: thang lớp (nội dung cố định ≤ z-30, menu nổi z-40, Drawer z-50, Dialog z-60) sửa hộp "Thêm dòng" bị thanh lọc đè; #105: thanh bên cố định khi cuộn; #106: thanh trên cố định (z-40); #107: lưới Kế hoạch giao dưới 1280px chỉ còn một cột cố định, NCC/PO gộp vào dòng phụ, nút Xóa cố định bên phải chỉ từ 1280px. #108: tiến độ, chốt Q-004 (a) và Q-001 (i); #109: **BR-59 chống leo thang đặc quyền** (Q-052 phương án B, chủ dự án chốt 10/11/2026): tạo hoặc sửa vai trò chỉ được tick quyền người thao tác đang có, gán vai trò chỉ được chọn vai trò có tập quyền nằm trong quyền của mình, vượt thì 403 kèm danh sách mã vượt; hàm thuần `auth/domain/escalation.ts`, AC-ADM-04.8 và 04.9, không đổi SQL. Deploy: run 42642955889 (`b91e14a`), 42655598691 (`ccd5028`), 42840826425 (`c0f101e`) |

**Quyết định chủ dự án (06 → 08/11/2026):** Q-004 (a: giữ toàn bộ cảnh báo là WARNING), Q-001 (i: số đếm của file schema là chuẩn), Q-052 (phương án B, 10/11/2026, đã làm ở #109), Q-065 (Cần hàng về trước lấy tầng 1: hàng đã lên lịch), Q-066 (Ngưỡng % = Tiêu hao MTD ÷ nhu cầu tháng), Q-067 (Lịch giao 7N = Σ kế hoạch giao trong (C, C+7], mọi dòng, không cộng TO), Q-068 → Q-075 (thiết kế file chốt: theo nhà máy, nạp sau thắng, chọn cho tháng của ngày chốt mới nhất và tháng sau, `import.run`, ngày hiệu lực, xem trước tác động để sau, định dạng như file toàn hệ thống); lead time NCC tính **ngày lịch**; thư mục `docs/references/logo-lhu` giữ trên máy, **không commit** (rà quyền logo khi chuyển public, mục 3z5).

**Lệnh SQL đã chạy lên `PremixTrack_V3` (08/11/2026, chủ dự án chạy, điều phối kiểm lại bằng login chỉ đọc):** B0 sao lưu (`/var/opt/mssql/data/PremixTrack_V3_truoc_file_chot_du_bao.bak`, 2.881 trang), B1 migration 007, B2 ba SP `usp_Forecast_*`, B3 `usp_Import_Forecast`, B4 `usp_Position_LoadSnapshot`. Deploy mã tương ứng chạy sau B4 (run 42453511017 `4bd53be`, run 42457402558 `10c91d1`). Hoàn tác từng SP: mục 3 của mô tả PR #92. **Đợt hai cùng ngày (do điều phối chạy theo lệnh duyệt của chủ dự án, tài khoản `sa` trên máy dev, chỉ ba lệnh):** B0 sao lưu mới (`/var/opt/mssql/data/PremixTrack_V3_truoc_xoa_cot_du_bao.bak`, 3.033 trang), B1 `usp_Forecast_PreviewReplace.sql`, B2 `usp_Position_LoadSnapshot.sql` (bỏ hai cột dự báo cũ); kiểm bản mã production `10c91d1` với thủ tục mới: Vị thế 72 cặp, 66 có dự báo, Bảng điều khiển và gợi ý 200; deploy `3db4843` (run 42466028392). Hoàn tác: `git show 5b0693f:database/procedures/position/usp_Position_LoadSnapshot.sql` rồi chạy lại.

**Dữ liệu thay đổi (DB dùng chung với prod):** chủ dự án nạp dự báo tháng 10 (5 bản 02/10 → 30/10) và tháng 11 (06/11), đủ 6 nhà máy, nên "Thiếu dự báo" còn 6 cặp (không có trong file); điều phối đặt lead time NCC = 3 ngày cho **10 NCC LOCAL** (SupplierID 1157 → 1166) bằng `PUT /suppliers/:id` của app (có nhật ký BR-53), 4 NCC IMPORT để trống (hàng nhập tính bằng tuần/tháng), nên "Đặt muộn nhất" có số ở khoảng 20 dòng. Hoàn tác: đặt lại về trống bằng chính API.

**Kiểm tra (08/11/2026, `dev` `4bd53be`):** `npm test` 2996/2997 PASS (1 ca `purchaseCreateConfirm` AC-SUP-07.6 lỗi CRLF trên Windows, CI Linux xanh); `npm run test:db` 261 PASS, 1 FAIL (`schema.db.test.ts` đếm vai trò, DB có vai trò tự tạo `FULL`; đã sửa ở #94, **chưa chạy lại**). Kiểm tay bằng Playwright: 12 trang, 1536/768/375px, sáng/tối, không tràn ngang; Vị thế đầu bảng y=286px lộ 6 dòng; `GET /position` 68–92ms với 72 cặp.

**Việc còn lại sau đợt này:** (1) ~~chạy lại `npm run test:db`~~ (xong 10/11/2026, `dev` `c0f101e`, DB NUC: 21 file, 263 PASS, 1 skipped, 0 FAIL, sau khi chạy migration 008); (2) ~~PR riêng xóa hai cột dự báo cũ ở `usp_Position_LoadSnapshot`~~ (xong, #98, SQL đã chạy 08/11); (3) ~~migration 008~~ (đã chạy 10/11/2026 trên `PremixTrack_V3`, tài khoản `sa`, theo lệnh duyệt của chủ dự án: ADMIN 21 → 31 dòng quyền, vai trò khác không đổi, mô tả ADMIN đã đổi chữ); (4) ~~áp khung mới cho Đề nghị mua, Kế hoạch giao, Tồn bị khóa, Điều chuyển~~ (xong, #99, #100); còn các trang quản trị (Tài khoản, Phân quyền, Nhật ký, Danh mục, Nạp dữ liệu) dùng khung chung mức thanh trên, chưa dùng thẻ lọc gọn riêng; chưa kiểm chế độ tối, tiếng Anh và thao tác ghi thật của các màn mới trên site thật (chờ test tay); (5) `ui-de-nghi-mua` (chọn nhiều dòng, panel chi tiết) chờ chủ dự án; (6) PR-D tùy chọn của file chốt (xem trước tác động Q-072, nút "chọn cho mọi nhà máy của file" Q-075); (7) nhập lead time thật cho NCC nhập khẩu nếu muốn "Đặt muộn nhất" cho hàng nhập; (8) ~~khóa/đổi mật khẩu `admin`, `demo_*`, `FULL`; dọn dữ liệu thử và mock (mục 3z6); thu hồi token GitHub `LXC101`, `GitRepo`~~ (chủ dự án báo đã làm xong 08/11/2026; các lần kiểm sau bằng tài khoản cũ sẽ không đăng nhập được, dùng tài khoản do chủ dự án cấp). Vận hành máy dev: ngày 08/11 đã gỡ 53 thư mục làm việc (worktree) đã merge (chủ dự án đồng ý), nhánh vẫn còn; 9 thư mục của các phiên con mới nhất và 1 thư mục cũ chỉ còn vỏ rỗng do phiên đang mở giữ, không ảnh hưởng.

## 3l. Việc nhỏ chờ gộp vào PR task kế tiếp

Quy tắc ở `.agent/rules.md` mục Git (gộp việc nhỏ, 26/10/2026). Làm xong thì xóa dòng khỏi danh sách.

- 10/11/2026: kiểm tay tài khoản viewer trên production `c0f101e` (Claude in Chrome, chỉ đọc): menu 7 mục, 5 màn quản trị báo "Không có quyền", không có nút ghi, 11 màn không tràn ngang; chưa kiểm trường hợp BR-59 chặn trên bản chạy thật (cần tài khoản có `role.manage` không phải ADMIN).
- 08/11/2026: danh sách "Việc còn lại sau đợt này" ở mục 3z8 (đặc biệt: chạy lại `npm run test:db`, PR xóa hai cột dự báo cũ của `usp_Position_LoadSnapshot`, migration 008).
- 06/11/2026: nợ UI và nợ kỹ thuật ở cuối mục 3z7 (chưa giao ai), trừ các mục đã xử lý ở 3z8; ~~câu giấy phép Roboto trong đặc tả chờ duyệt~~ (đã sửa sang SIL OFL 1.1 ở đặc tả 1.3.4, chủ dự án duyệt 08/11/2026).
- 06/11/2026: ghi chú ở tài liệu mock rằng cột "Ngày tạo", "Tuổi" của PO có thể lệch với file mock (Q-063).
- 06/11/2026: tên `zz_rt_27379` mất dấu trong dữ liệu (dọn khi mở công khai).

## 4. Việc chờ chủ dự án
1. ~~Review, commit bước 0, tạo repo GitHub, push `dev`~~ (xong 15–16/10/2026).
2. ~~Duyệt và chạy lệnh tạo DB `PremixTrack_V3` + login + seed (`docs/operations/local-development.md` mục 3). Sau đó chạy `npm run test:db` và kiểm health~~ (DB dựng, `test:db` PASS 17/10/2026; còn kiểm health, tạo ADMIN đầu tiên).
3. Trả lời trong `docs/open-questions.md`: Q-001 (số CHECK, UNIQUE của baseline), ~~Q-002 (health đọc metadata)~~ (chốt 28/10/2026, SP ở PR health); Q-003 (chống ghi đè lưới F07, chốt trước bước 10); Q-004 (mức WARNING/ERROR của kiểm chéo, chốt trước bước 5; chưa chốt thì giữ toàn bộ WARNING như FE).
4. Câu hỏi gửi giảng viên vẫn đang treo (chủ dự án đã chốt phương án nhóm 28/10/2026, mục 3z, **chờ giảng viên xác nhận**): Q-N02, Q-N03, Q-N04, R1, R2, Q-023, Q-005. ~~Q-N05~~ đã chốt: chủ dự án chọn Hybrid 01/11/2026 (Q-012) và báo giảng viên đã chốt đúng phương án này (mục 3z3; chưa có văn bản, nếu có thì dán vào `open-questions.md`).
5. Bước 1 (đã commit `e15b98f`): duyệt và chạy `run-sql.ps1 -Step procedures -Execute`; thêm `JWT_SECRET` vào `server/.env`; tạo ADMIN đầu tiên bằng `npm run create-admin`; chạy `npm run test:db`; đăng nhập thử trên giao diện (`docs/operations/local-development.md` mục 4).
6. ~~Trả lời Q-005 và Q-006~~ (chốt 28/10/2026: `/api/docs` luôn mở; `trust proxy` giao task deploy). Còn: trả lời Q-058 (deploy LXC 101: thư mục import/export, tên thư mục hoa/thường, HĐH và Node, reverse proxy/HTTPS, vị trí DB và chuỗi kết nối, systemd/pm2, cách cập nhật).
7. Bước 2 (commit `ac8b4b6`): ~~push `dev`~~ (đi theo PR của nhánh `chore/quy-trinh-pr`, xem mục 2b); duyệt `run-sql.ps1 -Step procedures -Execute` (mục 5 của `local-development.md`); chạy `npm run test:db`; thử màn hình Tài khoản với DB thật.
8. Quy trình PR (mục 2b): cho phép push nhánh `chore/quy-trinh-pr` và mở PR đầu tiên; đọc diff, xem CI rồi tự merge. Từ PR sau, agent tự push nhánh con và mở PR cuối task.
9. Sau khi merge PR đầu tiên: đặt ruleset cho `dev` theo mục 2b PR-4 (Settings → Rules → Rulesets, hoặc lệnh `gh` agent soạn sẵn).
10. ~~Bước 3: chạy SP, `test:db`, merge PR #3~~ (xong 17/10/2026).
11. ~~Merge PR `chore/test-db-collation` (sửa 2 test `test:db` nhạy collation tiếng Việt)~~ (PR #4, đã merge 17/10/2026).
12. Bước 4 (PR #5, `feat/b04-nap-master`): ~~chạy 4 kiểu TVP + 2 SP, `test:db`~~ (xong 18/10/2026, 46/46); đọc diff, merge PR; backup DB rồi nạp file Master mẫu thật để kiểm AC-03.01.
14. ~~Bước 6 (nhánh `feat/b09-vi-the`): sao lưu `PremixTrack_V3`, chạy 2 SP vị thế, `npm run test:db`, (tùy chọn) đo execution plan; lệnh ở `docs/operations/local-development.md` mục 12. Dán kết quả `test:db` vào PR rồi mới merge.~~ (xong 26/10/2026, 84/84)
13. Bước 5a (nhánh `feat/b07-ma-tran-quyen`): sao lưu `PremixTrack_V3`, duyệt và chạy migration 003 (`local-development.md` mục 11), chạy `npm run test:db`, dán kết quả vào PR rồi mới merge.
16. Bước 9 (nhánh `feat/b12-cau-hinh-nguong`): sao lưu `PremixTrack_V3`, chạy 8 SP F02b, `npm run test:db`, dán kết quả vào PR rồi mới merge (`local-development.md` mục 14).
17. ~~Bước 11 (nhánh `feat/b13-de-nghi-mua`): chạy kiểu TVP + 4 SP đề nghị mua, `npm run test:db`~~ (xong 27/10/2026, 147/147; giao diện DB thật PASS, đề nghị thử đã CANCELLED).
18. Bước 12 (nhánh `feat/b14-nhu-cau-sua-tay`): sao lưu `PremixTrack_V3`, chạy 3 SP `usp_DemandOverride_*` và `usp_Position_LoadSnapshot` đã sửa **trước khi chạy server bản mới**, `npm run test:db`, dán kết quả vào PR rồi mới merge (`local-development.md` mục 16). Kiểm tay có ghi thật lên `fact_Demand_Override` thì không dọn được (chỉ thêm dòng).
15. Bước 8 (nhánh `feat/b11-ton-bi-khoa`): sao lưu `PremixTrack_V3`, chạy 3 SP khóa, `npm run test:db` (xong 101/101), dán kết quả vào PR rồi mới merge (`local-development.md` mục 13).
19. ~~Bước 14 (nhánh `feat/b17-phan-quyen-nhat-ky`): sao lưu, chạy SP, `npm run test:db`~~ (xong 27/10/2026, 216/216). Còn: trả lời Q-026 (không chặn).
20. ~~Bước 15 bước 1 (nhánh `feat/b18-danh-sach-can-mua`): sao lưu `PremixTrack_V3`, chạy migration 004, 005 và 3 SP `usp_PurchaseNeed_*` (lệnh ở `docs/operations/local-development.md` mục 19), `npm run test:db`, dán kết quả vào PR rồi mới merge. Đồng ý (hoặc không) sửa đặc tả 5.9 dòng "Quyền" theo Q-028.~~ (CSDL xong 27/10/2026, 235/235). Còn: đồng ý (hoặc không) sửa đặc tả 5.9 dòng "Quyền" theo Q-028.
21. Triển khai LXC 101/102: xem mục 3z6 và `docs/operations/nhat-ky-trien-khai-lxc101.md`. ~~Còn: khóa hoặc đổi mật khẩu `demo_*` và `FULL` trước khi mở ngoài; dọn dữ liệu thử; thu hồi token GitHub `LXC101`, `GitRepo`~~ (chủ dự án báo đã làm xong 08/11/2026). Lịch: đóng băng code 20/11, nghiệm thu + debug 21–23/11, đệm 24/11, nộp 25/11 (chủ dự án xác nhận 06/11); báo cáo, slide, deploy song song từ nay.
22. Giao diện LHU (mục 3z5, 3z7, 3z8): M0 → M4, đợt 05/11 (#68, #71–#75) và đợt 06 → 08/11 (#76 → #95: khung mới, cột Vị thế, "PO chưa giao", file chốt dự báo, ADMIN đủ quyền) đã merge và deploy tới `10c91d1`; Q-061 làm xong ở #77. Còn: `ui-de-nghi-mua` (chờ xác nhận), áp khung mới cho Đề nghị mua và Kế hoạch giao.
23. Sau đợt 08/11 (mục 3z8): chạy lại `npm run test:db` (xác nhận ca vai trò đã qua); duyệt lệnh SQL cho PR xóa hai cột dự báo cũ của `usp_Position_LoadSnapshot`; migration 008 (tùy chọn); nhập lead time NCC nhập khẩu nếu cần; ~~khóa/đổi mật khẩu `admin`, `demo_*`, `FULL` trước khi mở cho người ngoài~~ (chủ dự án báo đã làm 08/11/2026, kèm dọn dữ liệu thử và thu hồi token GitHub).

## L1. 10/11/2026: tách tiến độ, đổi quy trình ghi tiến độ (PR #111, `7b456b4`)

- `docs/tien-do.md` 186.788 B → 8.903 B; bản gốc nguyên văn ở đầu file này (chỉ thêm 6 dòng đầu). Con trỏ "tien-do mục ..." ở 9 file đổi sang file này.
- Quy trình mới (`AGENTS.md` mục "Quy trình một task"): phiên task không sửa `tien-do.md` và file này; ghi dòng "Đề xuất cập nhật tiến độ" trong mô tả PR; phiên điều phối cập nhật. Trần 20 KB cho `tien-do.md`.
- `.gitignore` thêm `.claude/worktrees/`. `CLAUDE.md` và `.skill/*` không đổi (khung giảng viên giữ nguyên).
- Ngoài phạm vi, làm sau: cảnh báo CI khi `tien-do.md` > 20 KB; dọn trùng lặp `rules.md`/skill/`AGENTS.md` sau khi nộp; `.claude/rules/` (cần kiểm phiên bản và Antigravity).
- Cùng ngày: BR-59 (Q-052, #109), migration 008 chạy trên DB NUC, `test:db` 263 PASS, deploy `c0f101e`; Q-004 (a), Q-001 (i) `CONFIRMED`.

## L2. 14/11/2026: cụm nút xuống chân thanh bên (PR #113), dọn git, sửa quy tắc gộp việc nhỏ (PR #114)

- PR #113 (`6449413`, merge 10/11): cụm VI/EN + sáng/tối chuyển xuống chân thanh bên và ngăn kéo, AC-LAY-06.1 mới; thanh trên chỉ còn nút thanh bên, breadcrumb, menu người dùng. `npm test` 3163/3163. `NOT_RUN`: chưa đo đủ ma trận VI/EN × Sáng/Tối ở 375×667.
- Dọn git ở thư mục chính (14/11, không đổi code): xóa 2 worktree đã merge (khoảng 586 MB) và 7 nhánh local; trong đó `feat/to-tra-cuu` (`8236ff6`) là bản trước rebase của `100d214` đã vào `dev` qua PR #8, không còn gì riêng. Lưu trữ các phiên cũ gắn worktree; bật tự lưu trữ phiên khi PR đóng.
- Quy tắc (`.agent/rules.md` mục Git, chủ dự án duyệt 14/11): thư mục chính sạch khi ở `dev`, phiên điều phối sửa tiến độ trên nhánh `chore/tien-do-*`; việc nhỏ phiên điều phối tự làm được thì làm luôn trong PR tiến độ; mục 3l chỉ ghi việc phải chờ; gộp việc vào task nào thì viết vào prompt giao task. Lý do: phiên task chạy trong worktree riêng không thấy thay đổi chưa commit ở thư mục chính.
- `.gitignore` thêm `Claude outputs/` và `docs/references/logo-lhu/` (nguồn logo giữ trên máy, không commit).

## L3. 14/11/2026 (chiều): đóng `NOT_RUN` 375×667 (PR #115), tiến độ (PR #116)

- PR #115 (`59908dd`): một phiên sonnet đo ma trận 375×667 và 375×812 × {VI, EN} × {Sáng, Tối} cho AC-ALL-07.6 và AC-LAY-06.1: 8/8 đạt (Header 52px một hàng, nút menu 40×40px, nút tài khoản 42×40px, cụm ở chân ngăn kéo 40×40px nằm trọn khung nhìn). Kiểm tối/EN 4 màn Đề nghị mua, Kế hoạch giao, Tồn bị khóa, Điều chuyển ở 1536px và 375px: 32 ô đạt. Đo bằng Vite + API giả (`page.route`), không DB thật, không sửa code. CI xanh, điều phối đọc diff rồi merge.
- PR #116: đóng việc "ghi chú Q-063 ở tài liệu mock" mà không thêm file: `docs/MOCK_DT/` nằm trong `.gitignore` (dữ liệu mock không commit), còn dòng Q-063 ở `open-questions.md` đã ghi đủ lý do và quyết định giữ theo FE; gộp hai dòng `LAY-06.1` trùng ở `TRUY-VET-AC.md`; mục 3l rút gọn dòng 08/11 (chỉ còn khung lọc 5 trang quản trị, thao tác ghi thật của 4 màn mới), bỏ dòng Q-063.
- Chủ dự án tắt "tự lưu trữ phiên khi PR đóng" cho cả tài khoản (14/11), bật lại khi muốn.
- Chưa giao vì bị chặn: kiểm BR-59 trên bản chạy thật (cần tài khoản `role.manage` không phải ADMIN), `ui-de-nghi-mua` (chờ xác nhận), PR-D file chốt (Q-072, Q-075).

## L4. 14/11/2026 (tối): đo lại nợ UI 06/11 (PR #117), tiến độ (PR #118)

- PR #117 (`c2e131e`): một phiên sonnet đo lại 5 nợ ghi cuối mục 3z7, không đổi mã. Đã hết: lỗi `tsc` ở `delivery-plan.e2e.test.ts:268` (sửa ở `7876d52`); tên NL ở lưới Kế hoạch giao (hai dòng + tooltip, đúng AC-SUP-06.8); tab Gợi ý ở 1536px (AC-SUP-07.7). Đúng thiết kế: tab Nguyên liệu ở 1239px cuộn trong khung, trang không tràn (AC-LAY-01.4). Còn: ô `type=date` ra mm/dd/yyyy trên Chrome tiếng Anh, lệch AC-ALL-04.5, chuyển mục 4.7 chờ chủ dự án quyết. Đo bằng API giả, 3 ảnh `docs/playwright-mcp/no-3z7-*.png`. CI xanh.
- Phát hiện khi đo: `tsc --noEmit` ở `server/` còn lỗi cũ `userAdminServices.test.ts:237` và lỗi cấu hình test import từ `client/`; ghi vào 3l.
- PR #118: tiến độ; thêm dòng trống trước `## 3k` ở `TRUY-VET-AC.md` (đoạn đo của #117 nằm sát tiêu đề).

## L5. 14/11/2026: ô ngày thành giới hạn của AC-ALL-04.5 (PR #119)

- Chủ dự án chọn ghi giới hạn thay vì làm thành phần chọn ngày riêng (12 chỗ dùng, rủi ro trước đóng băng 20/11). `USER-STORIES.md` AC-ALL-04.5 thêm câu "Giới hạn": AC áp cho chữ hiển thị qua `fmt`; ô `<input type="date">` gốc theo ngôn ngữ trình duyệt/hệ điều hành, giá trị gửi server vẫn `yyyy-MM-dd`. `TRUY-VET-AC.md` dòng ALL-04.5 ghi theo. Bỏ mục 4.7 của `tien-do.md`.

## L6. 14/11/2026: deploy `4e37e2c` lên LXC 101 (PR #120)

- Chủ dự án duyệt deploy. Từ `c0f101e` tới `4e37e2c` chỉ có `b0165b1` (#113, giao diện, 7 file); không SP, migration hay thay đổi DB.
- Run 43602106329 lỗi ở `actions/checkout` vì truyền SHA ngắn `4e37e2c` (checkout coi là tên nhánh/tag); container cũ không bị đụng (health vẫn 200). **Bài học: input `ref` của `deploy.yml` phải là tên nhánh, tag hoặc SHA đủ 40 ký tự.**
- Run 43602231184 (SHA đầy đủ) `success`: health `UP`, trang phục vụ `<div id="root"`, `:prev` = image `c0f101e`, RAM 118,8 MiB / 1 GiB. Quay lui: chạy lại `deploy.yml` với SHA đầy đủ của `c0f101e`.

## L7. 14/11/2026: xuất Excel vị thế, kế hoạch giao, chụp lịch gửi NCC (PR #121 → #124)

- Yêu cầu chủ dự án 14/11: xuất Excel cho các module, lịch giao dạng ảnh gửi NCC. Điều phối đối chiếu bản FE: Excel kế hoạch giao và "Chụp lịch" đã có ở TASK-050, dùng quyền xem; chỉ Đề nghị mua có mã `.export`. Chủ dự án chọn: Excel cho Vị thế + Kế hoạch giao, ảnh PNG, quyền theo bản FE.
- PR #121 (`8125258`, tài liệu): US-POS-03, US-DEL-01, US-DEL-02 (16 AC), đặc tả 1.3.5 mục 5.4, 5.7 và D2 (mã `.export` chỉ cho chứng từ), Q-078 `CONFIRMED`, `xlsx` thêm mục đích ghi file ở trình duyệt, M04, M07. Mở ở `PROPOSED`, chủ dự án duyệt rồi mới merge.
- PR #122 (phiên sonnet): `GET /position/export` dùng lại `ListPositionService` (cùng lọc, sắp xếp, phạm vi nhà máy; mọi trang; trần 5.000 dòng), hàm thuần `domain/positionExport.ts`, ô chữ `t: 's'` chống công thức, thời điểm xuất qua `AppClock`; nút ở trang Vị thế. Không SP mới.
- PR #123 (phiên sonnet, song song, không chung file): chép `planExport`, `snapshotCanvas`, `zipStore` từ bản FE; mô hình ảnh chỉ 5 trường (AC-DEL-02.3); không `localStorage`; `xlsx` 0.20.3 thêm vào client, nạp động. Xung đột `TRUY-VET-AC.md` với #122, phiên con gộp `dev` và giữ cả hai phía.
- `NOT_RUN`: sao chép clipboard thật, tài khoản FACTORY thật. Production chưa deploy #122, #123.

## L8. 14/11/2026: deploy `9e5fda3` lên LXC 101 (PR #125)

- Chủ dự án duyệt deploy. Từ `4e37e2c` tới `9e5fda3`: #122 (Excel vị thế), #123 (Excel kế hoạch giao, chụp lịch gửi NCC) và tài liệu; không SP, migration.
- Run 43606871331 (SHA đầy đủ) `success`: health `UP`, trang phục vụ `<div id="root"`, `:prev` = image `4e37e2c`, RAM 118,9 MiB / 1 GiB. Chưa kiểm hai chức năng mới trên site thật bằng trình duyệt.

## L9. 14/11/2026 (tối): kiểm xuất Excel, chụp lịch trên production; sửa ngày giờ ZIP (PR #126, #127)

- Chủ dự án cho phép kiểm trên production, tự đăng nhập Cloudflare Access và ứng dụng (điều phối không nhập mật khẩu); chỉ đọc, không bấm Lưu.
- Admin: Excel vị thế 72 dòng (ô số, ô ngày `dd/mm/yyyy`, 0 ô công thức); Excel kế hoạch giao tuần 09/11: 44 chuyến; ảnh VL00007 chỉ có nhà máy, NL, tấn, PO, khớp Excel (4 chuyến, 130,076 t); ZIP 10 ảnh. Sao chép ảnh: khung trình duyệt tích hợp chặn clipboard, ứng dụng báo "Tải ảnh" đúng AC-DEL-02.5.
- FACTORY (chỉ BD): vị thế 12 cặp, Excel 12 dòng toàn BD; Excel kế hoạch giao 6 chuyến BD, 3 NCC; Chụp lịch chỉ 3 NCC, "Tải tất cả NCC (3)". Đếm dòng bằng cách bắt Blob tải về và giải nén trong trình duyệt.
- Lỗi tìm thấy: tệp trong ZIP mang ngày `1980-00-00` (bản FE để trống trường ngày giờ DOS). PR #126 (`eba154a`) ghi giờ chụp theo múi giờ ứng dụng, 3 ca test đáp án tính tay; deploy run 43609799053, kiểm lại trên production: 3 ảnh mang 14/11/2026 22:23:40.
- Còn `NOT_RUN`: sao chép ảnh trên Chrome thật.

## L10. 14/11/2026 (tối): RAM 1536m, lưu file nạp kiểu FE, tải lại và xem file gốc (PR #128 → #131)

- RAM (#128, #129): chủ dự án đề xuất tăng `mem_limit`; đo tại máy ~25–30 MiB RAM mỗi MB file Excel nén (file cỡ trần 20 MB ~800 MiB). LXC 101 3 GiB, bản cũ 1,5 GiB → đặt 1536m (không 2G). Deploy `d7f9efb`: 146,3 MiB / 1,5 GiB. File thật trên máy chủ chỉ ~18 KiB.
- Xem thư mục LXC 101 (File Browser trong Chrome, chỉ đọc): bản cũ lưu `ONHAND/7308_On Hand (Cut off 06h 261026).xlsx`, V3 lưu `<SHA-256>.xlsx`; phát hiện `.env` production thiếu xuống dòng (`importsNODE_ENV=production`), ghi vào 3l cho chủ dự án sửa.
- PR #130 (phiên Fable): US-SUP-12 (AC-SUP-12.1 → .6), đặc tả 1.3.6. Lưu tạm `_tmp/<SHA-256>` trước SP, đổi tên `<BatchID>_<tên>` sau khi có BatchID; `GET /imports/:batch/file`, `/content` (`import.view`, theo TASK-046 bản FE); đọc file cũ qua `FileChecksum`. SP `usp_Import_ListIssues` thêm cột cuối `FileChecksum`: chủ dự án nhờ điều phối chạy (`sa`, `PremixTrack_V3`, kiểm trước/sau), `test:db` 263 PASS.
- Deploy `c2845b0` (run 43614960408). Kiểm production bằng admin: lần nạp #5832 On Hand (file cũ tên SHA-256) xem nội dung 200, tải về 18.509 byte, SHA-256 trùng tên file trên máy chủ. FACTORY mở `/imports` → "Không có quyền" (AC-SUP-12.6).
- Ghi nhận: hộp xem lấy "dòng có dữ liệu đầu tiên" làm tiêu đề như bản FE; với file On Hand thật, dòng đầu có dữ liệu là một ô lẻ nên tiêu đề cột G hiện "72" thay vì chữ cái. Chưa sửa (giữ như FE).

## L11. 14/11/2026 (khuya): sửa `.env` production, chuyển thư mục file nạp (PR #132)

- Chủ dự án nhờ làm. Repo không có secret `ENV_FILE_V3` (`total_count` 0) và log deploy "dùng file đã có", nên `/opt/premixtrack_v3/.env` trên LXC 101 là nguồn duy nhất.
- Console LXC 101 (Proxmox, Chrome; chủ dự án tự đăng nhập), chỉ in dòng không bí mật: `NODE_ENV=production` đã có dòng riêng (dòng 1); dòng 15 là `IMPORT_RAW_DIR=/app/storage_data/importsNODE_ENV=production`. Sao lưu `/root/premixtrack_v3.env.bak-20261114` (600, ngoài thư mục deploy vì `rsync --delete`), `sed` khớp đúng dòng → `/app/storage_data/imports` (384 → 365 byte, giữ `runnerv3` 600).
- `mv -T 'importsNODE_ENV=production' imports` (chưa có `imports/`): 6 thư mục con, 44 file, uid 1001.
- Deploy `0ff5133` (run 43616404567): container Recreate; trong container `IMPORT_RAW_DIR=/app/storage_data/imports`, `NODE_ENV=production`, giới hạn 1,5 GiB. Tải lại #5832: 200, SHA-256 trùng file gốc.

## L12. 15/11/2026: đối chiếu UX bản FE và bản 3, 13 AC cho chi tiết cặp (PR #133)

- Chủ dự án thấy UX bản 3 chưa ổn ở chi tiết cặp. Đi thử cùng luồng bằng Playwright trên hai bản đang chạy (chủ dự án tự đăng nhập; không lưu dữ liệu): Bảng điều khiển → chi tiết cặp BD · 2300138 → khóa hàng → lịch giao → quay lại.
- FE: 5 nút thao tác trong khung chi tiết, không bảng nào cuộn ngang, khung dài 2087 px. Bản 3: chỉ hai nút "Sửa"; lịch sử sửa tay 801 px và bảng PO 892 px trong khung 678 px; khung dài 2737 px; `/delivery-plans` không đọc bộ lọc từ URL; ô ma trận nhảy sang `/position/detail` (lệch AC-VIE-01.2).
- PR #133 (chỉ tài liệu): AC-LOC-02.6 → .8, AC-LOC-03.6, .7, AC-POS-01.21, .22, AC-SUP-06.10 → .14, AC-VIE-01.5; UF-09 thêm hai nhánh; 13 dòng truy vết.
- Chủ dự án chốt 15/11 ba điểm khác FE: không tự điền số lượng vào ô ngày (G3), tuần mở ra là tuần mặc định, không tô dòng "vừa lưu". Ngữ cảnh đi lại đặt trên URL (`open=`, `from=position`), không giữ trong bộ nhớ như FE.
- Gói module M04, M05, M06, M07 thêm mục I-P-O cho 13 AC (PR tiến độ này). Không API, SP, quyền mới. Code chia hai task chỉ client; nhóm ưu tiên 3 (mục "Đề nghị mua đang gửi", "Lịch giao của cặp", thanh nhảy mục) chưa có AC.

## L13. 15/11/2026 (tối): code 13 AC chi tiết cặp (PR #135, #136)

- Hai phiên task (Sonnet, worktree riêng), chỉ client, không SP, API, quyền hay thư viện mới. Phiên điều phối xem danh sách file, mô tả PR, chờ CI xanh trên commit cuối rồi merge.
- PR #135 (`1aef03e`), 6 AC: `DemandOverrideSection.tsx` thành một khối một nút "Sửa" (chọn tháng trong hộp thoại), lịch sử gập hai dòng mỗi mục; bảng PO ở khung trượt chỉ mã NCC (tooltip tên), ẩn "Trạng thái dòng"; nút "Khóa hàng" (`CreateBlockDialog` nhận cặp chỉ đọc và ngày chốt đang xem) và "Mở khóa". Thêm `position/detailLogic.ts`, test `positionDetailActions.test.ts` 27 ca. Đo (API giả): bảng PO 678 / 678 px, lịch sử 678 / 678 và 301 / 301 px.
- PR #136 (`ca402ca`), 7 AC: `open=<factoryId>-<materialId>` mở khung trượt (gỡ bằng replace khi đóng), ô ma trận Bảng điều khiển đổi đích, nút "+ Lịch giao" và "Thêm lịch giao (PO bổ sung sau)", Kế hoạch giao đọc `factoryId`, `materialId`, `po`, `from` từ URL (lọc sẵn, mở sẵn hộp "Thêm dòng", đã có dòng thì tô), nút "← Quay lại Vị thế". Thêm `position/pairLinks.ts`, test `positionPlanLinks.test.ts` 35 ca. `npm test` 3320 PASS.
- Lỗi cũ sửa ở #136: `filtersFromUrl` trong `PositionPage.tsx` viết `/^d{4}-d{2}-d{2}$/` và `/^d+$/` (thiếu `\`), nên `snapshotDate`, `factoryId` trên URL luôn bị bỏ (thẻ mức ở Bảng điều khiển sang Vị thế không giữ ngày chốt, nhà máy). Phiên điều phối đã xác nhận lỗi trên `dev` trước khi merge.
- Còn lại: chưa deploy, chưa kiểm trên dữ liệu thật; Back của trình duyệt sau "Quay lại Vị thế" mở lại hộp "Thêm dòng" (ghi ở 3l).

## L14. 15/11/2026 (đêm): deploy `5c0ac49`, kiểm 13 AC chi tiết cặp trên production (PR #137 và PR tiến độ này)

- PR #137: tiến độ cho #135, #136 (mục L13). Chủ dự án yêu cầu deploy: `gh workflow run deploy.yml --ref dev`, run 43729718065 thành công, commit `5c0ac49`.
- Kiểm bằng Playwright trên `premixv3.dangbacnam.site` với phiên đăng nhập sẵn có (không nhập mật khẩu), cặp BD · 2300138, ngày chốt 30/10/2026; chỉ xem và mở hộp thoại rồi đóng, không lưu dữ liệu.
- Đạt: ô ma trận sang `/position?snapshotDate=2026-10-30&open=1494-1379` và khung tự mở; khung có "Sửa", "Lịch sử (2)", "Khóa hàng", hai "+ Lịch giao", "Thêm lịch giao (PO bổ sung sau)"; hộp Sửa có ô chọn tháng 10/2026, 11/2026; lịch sử đóng mặc định, mở ra không cuộn ngang; bảng PO 678 / 678 px (trước 892 / 678); hộp Khóa hàng có nhà máy, nguyên liệu chỉ đọc, ngày 30/10/2026.
- Đạt: "+ Lịch giao" PO 000900009 → Kế hoạch giao lọc BD, 2300138, PO đã có dòng nên tô dòng và báo; nút không PO mở hộp "Thêm dòng" điền sẵn, không số lượng; "← Quay lại Vị thế" mở lại khung; đóng khung gỡ `open`, `history.length` không đổi; `po` sai có thông báo, `factoryId=abc` như vào từ menu, `open=abc` không mở khung.
- Chưa kiểm: ẩn nút theo quyền (tài khoản khác), 375 px, tối, EN, lưu thật. Phát hiện ngoài AC: bảng dự phóng 28 ngày cuộn ngang 776 / 663 px; khung dài 2672 px (trước 2737). Mỗi trang có 1 lỗi console có từ trước deploy, chưa xem.

## L15. 16/11/2026: kiểm production đợt hai, tối ưu khung chi tiết cặp (PR #138 → #140)

- PR #138: tiến độ deploy `5c0ac49` và kết quả kiểm 15/11 (mục L14).
- Kiểm production `5c0ac49` bằng tài khoản admin (phiên đăng nhập sẵn có, không nhập mật khẩu): 375 px, tối, EN đều không tràn trang, không nút bị cắt. Lưu thật rồi hoàn lại: khóa 1 kg (khả dụng 18,408 → 18,407) và mở khóa; sửa nhu cầu tháng 10/2026 bằng đúng dự báo 190,756 kg rồi "Bỏ sửa tay"; thêm dòng kế hoạch không PO 0.001 tấn ngày 17/11, lưu, xóa, lưu. Dấu vết còn lại (không xóa được theo thiết kế): một lệnh khóa đã mở, hai dòng lịch sử nhu cầu, nhật ký; lý do đều ghi "Kiểm thử … 16/11/2026". Lỗi console mỗi trang là script thống kê Cloudflare bị CSP chặn.
- Số đo trước khi tối ưu: khung 2672 px; ba thẻ Tồn kho, Tiêu hao, Ngưỡng 550 px; bảng dự phóng 776 / 663 px (375 px: 776 / 270); bảng PO ở 375 px 447 / 286; ba mục rỗng 401 px; tải lại trang thì hộp "Thêm dòng" mở lại.
- PR #139 (tài liệu): AC-POS-01.23 → .29, AC-SUP-06.15, truy vết, Gói module M04, M07. Chủ dự án gợi ý chồng hai trường vào một ô.
- PR #140 (`ebc4f0e`, phiên task Sonnet, chỉ client): lần đầu 7 / 8 AC đạt, AC-POS-01.29 đo 2016 px (API giả) so với trần 1500 px; phiên task không nới AC. Chủ dự án duyệt cắt thêm: bảng dự phóng đóng hẳn mặc định, khung trượt bỏ dòng tiêu đề nhóm (sửa AC-POS-01.25); đo lại 1487 px. `npm test` 3355 PASS.
- Deploy `ebc4f0e` (run 43806257395). Đo production cặp BD · 2300138 ngày chốt 30/10/2026: khung mặc định 1419 px (1536 × 730), 1447 px (768 × 1024), 2080 px (375 × 812); mở hết 2100 / 2128 / 2931 px; không bảng nào cuộn ngang, trang không tràn ở cả ba cỡ. `add=1`: URL tự gỡ `add`, `po`; F5 và Back không mở lại hộp, bộ lọc và nút quay lại còn.
- Còn lại: ghi ở mục 3l (kiểm theo quyền; 375 px còn dài; số thập phân bảng dự phóng; hai mục cần server).

## L16. 16/11/2026 (chiều): khung chi tiết trên điện thoại, Bảng điều khiển tab Ma trận và lịch NCC giao (PR #141 → #145)

- PR #141: tiến độ cho #139, #140 và deploy `ebc4f0e` (mục L15).
- Chủ dự án yêu cầu: tối ưu tiếp khung chi tiết trên điện thoại, đưa ma trận ra tab riêng, thêm bảng lịch nhập theo ngày như Bảng điều khiển của bản FE. Đo production `ebc4f0e` ở 375 × 812 px: cuộn 2080 px, vùng nhìn 630 px (tiêu đề 52, thanh nhảy 53, chân khung 113 px), thẻ Tồn kho 627 px, thẻ PO 456 px; bảng dự phóng hiện 3 chữ số thập phân.
- PR #142 (tài liệu): AC-POS-01.30 → .34, AC-VIE-01.6 → .9, truy vết, Gói module M04, M05. Thẻ lịch dùng lại `GET /delivery-plans` và `tripStatus`, không API mới.
- Hai phiên task song song (Sonnet, worktree riêng, không sửa chung file); cả hai dừng một lần vì hết giới hạn sử dụng 5 giờ rồi làm tiếp. PR #143 (`2b48250`): tab "Tổng quan" / "Ma trận", thẻ "Lịch NCC giao", trang Kế hoạch giao đọc `weekStart`; `npm test` 3375 PASS. PR #144 (`58902e5`): khung điện thoại, đo API giả 1732 px. Sau khi gộp cả hai: `npm test` trên `dev` 3389 PASS.
- Deploy `58902e5` (run 43835374403). Production: tab và thẻ lịch chạy đúng với dữ liệu thật (16/11: 3 chuyến 0.74 tấn; 15/11 không có chuyến; 14/11: 6 chuyến 38.675 tấn, Trễ; bấm chuyến mở Kế hoạch giao VL2 tuần 09/11). Khung điện thoại đo 1878 px, AC-POS-01.33 KHÔNG đạt (API giả lệch 146 px vì dữ liệu giả thiếu nhãn cờ, dòng phân loại dài, cảnh báo dưới an toàn).
- Chủ dự án duyệt cắt thêm. Phiên điều phối đo từng phần trên production (Dự phóng 570, PO 360, Tồn kho 349, Nhu cầu 203 px) và yêu cầu dữ liệu giả phải khớp production trước khi sửa (gốc 1869 so với 1878 px), mục tiêu 1650 px. PR #145 (`4a3dc92`): ghi chú dự phóng sau nút xem bảng, mốc một dòng, thẻ Nhu cầu gọn, giảm đệm khối PO, nút thanh nhảy ≥ 40 px dưới 1024 px; đo API giả 1636 px; `npm test` 3395 PASS.
- Deploy `4a3dc92`: run 43838026125 kẹt "queued" phía GitHub (không tạo job, không hủy được; runner online, rảnh; GitHub báo bình thường); kích lại run 43839421793 thành công. Đo production: 375 × 812 px cuộn 1652 px (EN tối 1748 px), vùng nhìn 686 px, ô lưới cao nhất 64 px; 768 × 1024 px 1455 px, nút thanh nhảy 40 px; 1536 × 730 px 1419 px; không cuộn ngang ở cả ba cỡ; bảng dự phóng hiện số nguyên.
- Còn lại: ghi ở mục 3l (kiểm theo quyền; bản EN sát trần; hai mục cần server).

## L17. 16/11/2026 (tối): kiểm ẩn nút theo quyền bằng tài khoản viewer (PR #146 và PR tiến độ này)

- PR #146: tiến độ cho #142 → #145 và deploy `4a3dc92` (mục L16). Lưu trữ ba phiên task 3, 4, 5 sau khi kiểm worktree sạch và không còn commit ngoài `dev`.
- Chủ dự án tự đăng nhập "Demo Viewer" (vai trò Chỉ xem) trong cửa sổ Playwright; phiên điều phối chỉ xem, không gửi lệnh ghi. Production `4a3dc92`, cặp BD · 2300138, ngày chốt 30/10/2026.
- Đạt: khung trượt và trang đầy đủ của chi tiết cặp không có "Sửa", "Bỏ sửa tay", "Khóa hàng", "+ Lịch giao", "Thêm lịch giao" (AC-LOC-02.8, AC-SUP-06.14); Tồn bị khóa không có nút khóa, mở khóa; Kế hoạch giao mở bằng URL có `add=1` thì lọc BD, 2300138 nhưng không mở hộp "Thêm dòng", không có ô nhập, "Thêm dòng", "Lưu kế hoạch", "Đề xuất" (còn "Xuất Excel", "Chụp lịch" theo Q-078); Tài khoản, Phân quyền, Nhật ký, Nạp dữ liệu báo "Không có quyền"; Danh mục xem được; menu 7 mục.
- Bảng điều khiển với viewer có hai tab và thẻ "Lịch NCC giao" (viewer có `delivery-plan.view`), nên AC-VIE-01.9 chưa kiểm được trường hợp ẩn.
- Chưa kiểm: ghi ở mục 3l (tài khoản factory, vai trò thiếu `delivery-plan.view`, nút "Mở khóa" với viewer, gọi thẳng API ghi để thấy 403: dựa vào test tự động).

## L18. 16 → 17/11/2026: F09 Đề nghị điều chuyển giữa các nhà máy (PR #147 → #151)

- PR #147: tiến độ kiểm ẩn nút theo quyền bằng viewer (mục L17). Kiểm phạm vi nhà máy bằng "Demo Factory BD" trên production `4a3dc92`: bộ lọc chỉ BD, 12 cặp; cặp VL2 mở bằng `open=` và trang đầy đủ → "không thuộc nhà máy được gán", API 403; Kế hoạch giao với `factoryId` của VL2 và `add=1` → bỏ qua; thẻ lịch chỉ chuyến BD; Điều chuyển chỉ TO có BD là một đầu.
- Chủ dự án yêu cầu luồng đề xuất điều chuyển "như lệnh mua hàng". Phiên điều phối quét M10 (chỉ tra cứu TO) và tham khảo frePPLe (đề xuất → duyệt → xác nhận), ERPNext (yêu cầu vật tư mục đích mua hoặc chuyển kho), Odoo (tiếp tế từ kho khác). Chủ dự án chọn "làm đủ luồng" và chọn trực tiếp: nhà máy cho giữ trên ngưỡng Cảnh báo; thời gian vận chuyển một số chung; PLANNER tạo; đề nghị SENT trừ vào gợi ý mua.
- PR #148 (tài liệu): BR-60 → BR-66, US-SUP-13, UF-17, M14, đặc tả 5.10, plan `TASK-TR-plan.md`, Q-079, Q-080; 4 mã quyền đặt ở mục "dự kiến" vì `permissionMatrix.test.ts` buộc bảng mục 2 khớp CSDL. Chủ dự án duyệt thêm 5 chi tiết do phiên điều phối đề nghị.
- PR #149 (TR-DB, Sonnet): migration 009, 6 SP, sửa 3 SP chỉ thêm ở cuối. Chủ dự án nhờ phiên điều phối chạy SQL: kiểm phiên `sqlcmd` (login có quyền, DB đúng), sao lưu `PremixTrack_V3_pre_migration009_20261116.bak` (copy-only, checksum), chạy từng lệnh và kiểm sau mỗi bước; production vẫn chạy với SP mới. `test:db` lần 1: 300 PASS, 4 FAIL (`ALTER TABLE ADD` đặt `TransferLeadDays` cuối bảng trong khi baseline đặt giữa; số quyền và số tập kết quả cũ trong test); sửa ở `41a9853` (không đổi SQL); lần 2: 304 PASS.
- PR #150 (TR-API, Sonnet; dừng một lần vì hết giới hạn 5 giờ): module `transfer-request`, BR-62 ở `suggestPurchaseQty`, `transferLeadDays`. Phát hiện lỗi tài liệu của phiên điều phối: BR-62, AC-SUP-13.5 ghi Danh sách cần mua dùng BR-25a, thực tế không (Q-081). Chủ dự án chốt không trừ ở Danh sách cần mua; sửa câu chữ trước khi merge. Rủi ro hai request tạo cùng lúc cùng vượt dư: chấp nhận, không thêm khóa.
- PR #151 (TR-UI, Sonnet; dừng một lần vì hết giới hạn tuần): tab, hai mục ở chi tiết cặp, hộp tạo có xác nhận, ô cấu hình. Đo API giả: có đề xuất hoặc đề nghị thì khung vượt trần (1560 → 1720 px; 1859 → 2035 px). Chủ dự án chốt gập hai mục sau nút đếm số: 1454 px và 1732 px (VI) mọi trường hợp; EN 375 px 1764 px, ghi nhận.
- Deploy `814ad9d` (run 44025158147). FACTORY: tab có, không nút, không gọi API đề xuất. PLANNER (cặp BD · 2300138, ngày chốt 30/10): HG dư 28,648 kg (56,763 − 15 × 1,874.33), thiếu BD 61,187 kg (10 × 15,126.33 − 90,076); 30,000 kg → 400 "tối đa 28648"; tạo 1 kg `TR261117-001` → gợi ý mua 61,186, dư HG 28,647, panel Gợi ý ghi "Điều chuyển đang gửi đến: 1"; xuất Excel đúng ô; MATCHED thiếu số TO bị chặn; hủy → số về như cũ. Khung với PLANNER: 1464 / 1500 / 1700 px (1536 / 768 / 375).
- Còn lại: ghi ở mục 3l.

## L19. 17/11/2026: sửa nhỏ F09 (PR #153), dọn bảng tiến độ, mở đợt việc A → D

- PR #153: file Excel đề nghị điều chuyển ghi trạng thái bằng chữ thay mã `SENT`; hộp đổi trạng thái xóa câu "cần nhập số TO" khi đổi sang "Đã hủy". Điểm "bấm dòng không mở chi tiết" không phải lỗi, bỏ khỏi 3l. Production chạy `a5ab34a`.
- `docs/tien-do.md` gần trần 20 KB: chuyển 23 dòng bảng mục 1 trạng thái `DONE` (bước DB → UI6) xuống đây, nguyên văn bên dưới.
- Chủ dự án chốt thứ tự đợt cuối (17/11): trước đóng băng 20/11 làm D (tài liệu trả lời góp ý, `docs/chuyen-giao/`), B kéo thả file, C lõi (MOCK_SV thành ERP giả lập, Docker thường trực trong LXC 101) rồi B kéo dữ liệu qua API, A Kế hoạch giao Tuần/Tháng + Ctrl K; sau đóng băng: API ghi của MOCK_SV, B quét thư mục (chủ dự án chưa chọn hướng).

Dòng bảng chuyển từ `docs/tien-do.md` mục 1:

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| DB | Dựng DB `PremixTrack_V3`, `test:db` lần đầu | `DONE` (17/10) | #4 | 3e |
| 4 | F03a: nạp Master Data (xem trước, ghi, lưu file gốc) | `DONE` (`test:db` PASS 46/46, 18/10) | #5 | 3f |
| TO | Tra cứu Điều chuyển nội bộ; migration 001, 002 | `DONE` (`test:db` PASS 62/62, 25/10) | #8 | 3g |
| QT | Rà quy trình 6 bước, WP0 → WP8, USER-STORIES, SRS (chỉ tài liệu) | `DONE` (chủ dự án duyệt Q-022, 25/10) | #14 – #26 | 3i, 3j |
| 5a | Ma trận quyền mới, migration 003, `audit.view` | `DONE` (`test:db` PASS 65/65, 26/10) | #27 | 3k |
| 6 | F04a: bảng vị thế, chi tiết cặp | `DONE` (`test:db` PASS 84/84, 26/10) | #33 | 3n |
| 10 | F07: kế hoạch giao tuần | `DONE` | #39 | 3t |
| 13 | F04c: dự phóng 28 ngày, đề xuất lịch giao; không SP mới | `DONE` (CI xanh; còn `NOT_RUN` ghi ở mục lịch sử) | #40 | 3u |
| CV | Chốt việc chờ, đóng `NOT_RUN` giao diện, rà soát chéo (28/10) | `DONE` | #44, #45, #46 | 3x, 3z, 3y |
| Health | Health qua stored procedure | `DONE` (Q-002 chốt) | #48 | 3z2 |
| Auth | Refresh token HttpOnly (Q-012 Hybrid); migration 006 | `DONE` (`test:db` PASS 253/253, 01/11) | #49 | 3z3 |
| i18n | Giao diện song ngữ VI/EN (US-ALL-04, US-ALL-05) | `DONE` | #50 – #52 | 3z4 |
| LHU | Nhận diện thương hiệu LHU, giao diện phẳng, sidebar | `DONE` | #57 – #64 | 3z5 |
| UI1 | Đợt UI/UX 04 → 05/11: Vị thế, Kế hoạch giao, Đề nghị mua | `DONE` | #68, #71 – #75 | 3z7 |
| UI2 | Đợt 06 → 08/11: khung mới, cột Vị thế, "PO chưa giao", file chốt dự báo, BR-58 | `DONE` | #76 – #95 | 3z8 |
| UI3 | Dọn nợ kỹ thuật, khung Đề nghị mua / Kế hoạch giao, chọn cả file, z-index, thanh cố định, BR-59 | `DONE` | #97 – #109 | 3z8 |
| TD | Cập nhật tiến độ 10/11 (`c0f101e`, test:db xanh, migration 008) | `DONE` | #108, #110 | 3z8 |
| TD2 | Tách `tien-do.md` (186 KB → 9 KB), đổi quy trình ghi tiến độ, bỏ qua `.claude/worktrees/` | `DONE` | #111, #112 | L1 |
| UI4 | Cụm VI/EN + sáng/tối chuyển xuống chân thanh bên và ngăn kéo (AC-LAY-06.1) | `DONE` (`NOT_RUN` 375×667 đóng ở #115) | #113 | L2 |
| TD3 | Dọn worktree và nhánh local cũ; sửa quy tắc gộp việc nhỏ, thư mục chính sạch khi ở `dev`; `.gitignore` thêm 2 mục | `DONE` | #114 | L2 |
| UI5 | Đo ma trận 375×667 và 375×812 × VI/EN × Sáng/Tối (ALL-07.6, LAY-06.1: 8/8 đạt); kiểm tối/EN 4 màn mới (32 ô đạt); chỉ tài liệu | `DONE` (đo bằng Vite + API giả, không DB thật) | #115 | L3 |
| TD4 | Tiến độ 14/11 (chiều), đóng việc ghi chú Q-063 (đủ ở `open-questions.md`; `docs/MOCK_DT/` không commit), gộp dòng LAY-06.1 trùng | `DONE` | #116 | L3 |
| UI6 | Đo lại 5 nợ UI/kỹ thuật 06/11 (mục 3z7): `tsc` e2e, tên NL ở Kế hoạch giao, tab Gợi ý đã hết; tab Nguyên liệu cuộn trong khung (đúng AC-LAY-01.4); ô ngày mm/dd/yyyy ghi thành giới hạn của AC-ALL-04.5 (#119); không đổi mã | `DONE` | #117, #118 | L4 |

## L20. 17 → 18/11/2026: đợt cuối trước đóng băng — nạp dữ liệu B1/B2/B3, Kế hoạch giao Tuần/Tháng + Ctrl K, trả lời giảng viên (PR #154 → #160)

- Thứ tự chủ dự án chốt 17/11: D → B1 → C lõi + B3 → A; quét thư mục chọn hướng máy chủ (không File System Access API). Phiên điều phối giao bốn phiên con (sonnet), mỗi phiên soạn AC → dừng chờ duyệt → code; điều phối đề xuất trả lời mọi Q, chủ dự án duyệt theo đề xuất: Q-090 → Q-094, Q-095 → Q-097, Q-098, Q-099.
- Merge lần lượt, CI xanh từng PR: #155 (B1 + B3) → #157 (tài liệu D) → #156 (A, sau khi đo bổ sung AC-DEL-03.13: 1397 / 1700 px) → #158 (B2) → #159 (tiêu đề theo chế độ, lỗi thấy khi kiểm production) → #160 (cột Số TO tràn chữ, chủ dự án báo bằng ảnh).
- Deploy: `bb0ea53` (run 44096618421), `e85e91b` (run 44101133410), `49f10df` (run 44194255605); health UP, RAM 146–148 MiB. Kiểm production bằng Chrome đã đăng nhập sẵn của chủ dự án (không nhập mật khẩu, không lưu/ghi).
- MOCK_SV (việc C, ngoài repo V3): git cục bộ, API đọc, reset-demo, Docker; chưa lên LXC 101. Không đổi SP, schema ở đợt này nên không chạy `test:db`.

## L21. 18/11/2026: MOCK_SV lên LXC 101, nạp bù 18 ngày chốt từ ERP, trả lời giảng viên phần mất kết nối

- Kiểm site `bb0ea53`/`e85e91b`/`49f10df` bằng Chrome đã đăng nhập sẵn (không dùng mật khẩu gửi qua trò chuyện). Hai lỗi chủ dự án hoặc điều phối thấy được sửa ở #159 (tiêu đề theo chế độ) và #160 (cột Số TO).
- MOCK_SV lên LXC 101, chủ dự án duyệt từng bước, SSH bằng khóa có sẵn của máy dev: bước 1 chỉ đọc (available 1880 MiB, mạng `premixtrack-v3_default`); bước 2–4 chép bằng `git archive`, `.env` khóa 48 ký tự sinh trên máy chủ (quyền 600), `docker compose -p premixtrack-erp-mock up -d --build`; đổi cổng 3000 → 4100 theo yêu cầu chủ dự án (3000 là cổng host của bản FE); bước 5 sao lưu `.env` V3, thêm `ERP_BASE_URL`, `ERP_API_KEY` (chép trên máy chủ), `docker compose -p premixtrack-v3 up -d`. Secret `ENV_FILE_V3` trống nên deploy sau giữ `.env`.
- V3 có ngày chốt 19/10 → 30/10; thiếu 31/10 → 17/11. Đối chiếu On Hand 30/10 V3 ↔ ERP trùng (70 dòng, 828 919,375 kg). Nạp bù 18 ngày theo ngày tăng dần bằng chính API của nút "Lấy từ ERP" (xem trước → ghi kèm checksums): 18/18, 0 lỗi, 0 cảnh báo, 0,9–1,2 giây mỗi ngày.
- Tài liệu trả lời giảng viên: số đo câu 7, mục "Khi ERP mất kết nối", Q-100 (outbox, để sau ngày nộp); Q-087, Q-089 cập nhật.

## L22. 18/11/2026 (tối): chọn nguồn ERP, lỗi 424 qua Cloudflare, giao diện MOCK_SV trên erp.dangbacnam.site (PR #163, #164)

- PR #163 (phiên B, chủ dự án duyệt Q-101 → Q-103 theo đề xuất): `ERP_SOURCES` + `ERP_SOURCE_<ID>_LABEL/_URL/_KEY` (tối đa 5, tương thích biến cũ), client chỉ gửi `sourceId`; "Chi tiết kết nối" chỉ người có `system-config.edit` (trường `connection` không có với người khác); sửa AC-SUP-04.11 bằng AC-SUP-04.29. 3812 ca PASS. Deploy `80f53e8`; `.env` V3 chuyển sang nhiều nguồn (sao lưu `.env.bak-20261118-nguon`), thêm `erp-lan` `http://192.0.2.10:4100` (sao lưu `.env.bak-20261118-lan`): xem trước qua LAN 634 ms, 6 lời gọi 200.
- Kiểm production thấy Cloudflare thay phản hồi 502 của máy gốc bằng trang HTML → giao diện hiện "Không gọi được API (HTTP 502)". PR #164: mọi lỗi nguồn ngoài (ERP, thư mục) trả 424 + `error.code` (`ERP_UNREACHABLE`, `ERP_TIMEOUT`, `ERP_BAD_RESPONSE`, `ERP_AUTH_REJECTED`, `ERP_NOT_CONFIGURED`, `FOLDER_UNAVAILABLE`), client có câu riêng cho phản hồi HTML của proxy; sửa AC-SUP-04.12, .20. 3839 ca PASS. Deploy `47defeb` run 44237122713: nguồn "ERP mất kết nối (demo)" hiện đúng "Không kết nối được ERP… Chưa ghi gì."
- MOCK_SV `c6e1fb2` (phiên C): `public/` vào image, đăng nhập Basic bắt buộc ở production, `ERP_UI_READONLY=1`, cổng host `${ERP_UI_BIND}:4100`. Triển khai: `.env` thêm `ERP_UI_USER=erpdemo`, mật khẩu 24 ký tự sinh trên máy chủ (chủ dự án tự đọc qua SSH), `ERP_UI_BIND=0.0.0.0` (sao lưu `.env.bak-20261118`). Kiểm: không đăng nhập 401, đúng 200, POST khi chỉ xem 403, từ LAN 401, V3 `/api/erp/v1` vẫn 200.
- Cloudflare (chủ dự án chọn "chỉ mở giao diện", điều phối thao tác trên Chrome đã đăng nhập): Access app `erp` cho `erp.dangbacnam.site` gắn chính sách có sẵn `Only_Me` (tạo trước), rồi route `erp.dangbacnam.site` → `http://192.0.2.10:4100` trên tunnel `NUC.CAY6.Promox` (CNAME tự tạo). Kiểm từ ngoài chưa đăng nhập: `/`, `/api/erp/v1/health`, `/api/onhand` đều 302 sang Access. Không tạo Bypass (phân tích: rủi ro chính là spam vì MOCK_SV không giới hạn tần suất); nguồn Cloudflare cho V3 sẽ cần Service Token, để sau ngày nộp.

## L23. 18/11/2026 (tối): nạp từ thư mục thật, nguồn ERP qua Cloudflare bằng Service Token (PR #166)

- "Nạp từ thư mục" trên production: điều phối tạo `/opt/DataImport_premixtrack_v3/imports/181126/` (5 file lấy từ MOCK_SV, khớp SHA-256, thêm `ghi-chu.txt`, chủ 1001). Ô chọn hiện "5 file nhận diện"; xem trước bỏ qua `ghi-chu.txt` ("không phải file .xlsx"), báo trùng nội dung lần nạp ERP (#10047 → #10051); ghi #10052 → #10056, kiểm chéo 0 cảnh báo; thư mục không đổi (AC-SUP-04.22), file gốc lưu `ONHAND/10052_…`.
- PR #166 (phiên B, chủ dự án duyệt Q-104, Q-105): biến `ERP_SOURCE_<ID>_CF_ACCESS_ID/_SECRET`, chỉ gửi header tới đúng nguồn `https`, Access chặn → 424 `ERP_GATEWAY_AUTH_REJECTED`, cờ "Qua cổng Zero Trust" ở Chi tiết kết nối. 3864 ca PASS. Deploy `4c57561` run 44243676988.
- Cloudflare (Chrome đã đăng nhập, chủ dự án duyệt): Service Token `premixtrack-v3-erp` (1 năm), app `erp-api` cho `erp.dangbacnam.site/api/erp/v1` với policy `V3_ServiceToken` (Service Auth, Include Service Token). Không token → 403; giao diện vẫn sau `Only_Me`.
- `.env` V3: thêm nguồn `erp-cloudflare` (sao lưu `.env.bak-20261118-cf`), chủ dự án tự nhập Client ID/Secret bằng `read -s`. Lần đầu 403 (V3 báo đúng `ERP_GATEWAY_AUTH_REJECTED`, đo thật Q-104; nhật ký Service Auth trống, token "Not Seen Yet"): secret lưu 82 ký tự do dán thừa. Sửa: Rotate secret (Revoke immediately), nhập lại (54 ký tự, `cfast_`). Secret từng bị dán vào trò chuyện đã được chủ dự án rotate lại; secret đang dùng chưa từng xuất hiện trong trò chuyện (chủ dự án xác nhận 18/11/2026).
- Kết quả: `erp-cloudflare` xem trước 5 file, ngày chốt 17/11, 0 lỗi, mỗi lời gọi 107–826 ms (nội bộ 4–7 ms, LAN 6–30 ms), không lộ token. Một lần 424 chập chờn qua Internet, thử lại được.

## L24. 18/11/2026 (đêm): khóa liên tab, giao diện theo bản mẫu, trần khung chi tiết, liên kết xem TO (PR #168 → #171)

- PR #168 (`00eea5d`): điều phối mở 6 iframe song song trên production làm admin bị đăng xuất (reuse detection). Sửa bằng `withCrossTabLock` trong `singleFlight`, AC-ALL-03.7, .8; 3873 ca PASS. Q-106 (ân hạn ở server): chủ dự án quyết giữ nguyên cho bản nộp. Từ đây đo production tuần tự từng iframe.
- PR #169 (`2ffe538`): áp giao diện bản mẫu, thẻ bo 12 px, giữ 3 màu primary, `brand.config.ts` và `docs/operations/doi-thuong-hieu.md`; 3884 ca PASS. Ngoại lệ: khung chi tiết cặp còn vượt trần AC-POS-01.29, .33 khi merge, chủ dự án chọn "Merge, sửa riêng"; #170 sửa ngay sau đó.
- PR #170 (`d26b5ba`): gập TO đang đi đường và Phiếu nhận sau nút, nhãn mức cách thanh nhảy mục ≥ 8 px (AC-POS-01.27 sửa, AC-POS-01.35 mới); 3895 ca PASS.
- PR #171 (`daf5ae3`): liên kết "Xem tất cả TO" và `/transfers?search=` (AC-POS-01.36, .37). Deploy tạm `c10f4e1` đo được EN 1536 px = 1504 px, vượt trần 4 px (mock không lộ vì tiêu đề thật dài hơn) → quay về `d26b5ba`. Chủ dự án duyệt nhãn ngắn trong khung trượt; `c134547` đo lại đạt; 3903 ca PASS.
- Số đo production `daf5ae3` (bundle `index-DTPboC4W.js`, BD · 2300138, ngày chốt 30/10): VI 1536 px 1476, VI 375 px 1712, EN 1536 px 1476, EN 375 px 1788 (chưa có trần riêng). Quay lui bằng workflow phải truyền mã commit đầy đủ: mã rút gọn làm bước checkout lỗi (run 44310936289).
- MOCK_SV: đưa lên GitHub private `425000218/Mock_SV`, bản `86516e2` có API ghi (PR → PO, TR → TO, nhập kho, tiêu hao, đóng PO) và kịch bản BR-65 mục 13.3; chạy trên LXC 101.
- File Browser: chủ dự án tự chạy lệnh cấp ACL, tạo được thư mục trong `imports`; file tạo trước khi cấp quyền (thư mục `181126`) chưa sửa được.

Dòng bảng `DONE` chuyển từ `docs/tien-do.md` để giữ file dưới 20 KB:

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| XU | Xuất Excel vị thế (US-POS-03, `GET /position/export`, dựng ở server), Excel kế hoạch giao (US-DEL-01) và chụp lịch PNG gửi từng NCC + ZIP (US-DEL-02, chép TASK-050 bản FE, bỏ "Đã gửi"); quyền xem (Q-078); không SP mới | `DONE` (CI xanh; kiểm production 14/11 bằng admin và FACTORY BD: đạt; ZIP sửa ngày giờ ở #126; còn `NOT_RUN`: sao chép clipboard trên Chrome thật; `test:db` không cần vì không đổi SP) | #121, #122, #123, #126 | L7, L9 |
| RAM | `mem_limit` của `premixtrack-v3-app` 1024m → 1536m (đề xuất chủ dự án, đo đỉnh RAM khi đọc Excel tại máy; LXC 101 3 GiB, bản cũ 1,5 GiB nên không đặt 2G) | `DONE` (deploy run 43611214775: 146,3 MiB / 1,5 GiB; còn: đo đỉnh khi nạp file thật lớn nhất lúc nghiệm thu) | #128, #129 | nhật ký LXC 101 mục 22 |
| FG | US-SUP-12: lưu file nạp `<BatchType>/<BatchID>_<tên gốc>` như bản FE (lưu tạm `_tmp/<SHA-256>` trước SP, đổi tên sau khi có BatchID); "Tải file gốc", "Xem nội dung" ở Lịch sử nạp (`GET /imports/:batch/file`, `/content`, quyền `import.view`, theo TASK-046 bản FE); file cũ tên SHA-256 vẫn đọc được | `DONE` (`test:db` 263 PASS; kiểm production #5832: xem nội dung 200, tải về trùng SHA-256 file trên máy chủ) | #130, #131 | L10 |

## L25. 18 → 19/11/2026: thanh chi tiết cặp, Đồng ý tạo TO sang MOCK_SV (PR #173 → #177)

- Chủ dự án yêu cầu 18/11: hiện mã nhà máy, mã và tên nguyên liệu trên thanh nhảy mục; tạo TO từ chi tiết cặp, Hủy hoặc Đồng ý ở danh sách đề nghị, đẩy sang MOCK_SV sinh số TO, đồng bộ về V3, có nhật ký trực quan. Lịch mới: đóng băng 27/11, nghiệm thu 28/11, nộp 29/11.
- PR #173 (`ab151ce`): AC-POS-01.38, chỉ client. Đo production: VI 1476 / 1712 px, EN 1476 / 1788 px.
- PR #174 (`d836895`): BR-67 → BR-70, US-SUP-14 (30 AC), UF-18, M14 bản 1.1, Q-107 → Q-118. Chủ dự án chọn: ghi TO vào V3 ngay, gợi ý mua trừ hàng đang đi đường (Q-110), MOCK_SV tự xuất và tự nhận theo ngày (Q-112), chưa làm outbox (Q-100).
- T1 MOCK_SV `2acd1fc`: nhận `plannedShipDate`, `plannedReceiveDate`; triển khai LXC 101, 15 file của 3 ngày chốt giữ nguyên SHA-256, sao lưu ở `/root/erp-mock-bak-t1/`.
- PR #175 (`4f91d85`): migration 010, 4 SP mới, 4 SP sửa; chủ dự án chạy sau khi sao lưu `PremixTrack_V3_truoc_010.bak`; `test:db` 333 PASS, 1 skipped.
- PR #176 (`348ff77`): domain, cổng ghi ERP, API approve và timeline; chủ dự án chốt chặn Hủy đề nghị đã gửi ERP khi chưa cấu hình nguồn ghi (AC-SUP-14.14). Điều phối chạy thêm hợp đồng với bản MOCK_SV thật ở máy: đạt.
- PR #177 (`b93f688`): giao diện Tạo TO, hộp Đồng ý, dòng thời gian; 4081 ca PASS. `.env` production thêm `ERP_WRITE_SOURCE=erp-mock` (sao lưu `/root/v3-env-truoc-t5.bak`).
- Chạy thật 18/11 23:58: `TR261118-001`, 1 kg 3800110 HG → BD → `HQ/TO/99000001`; gợi ý BD 322 → 321 kg, dư HG 1.461 → 1.460 kg. Deploy `b93f688` run 44353877660.

Dòng bảng `DONE` chuyển từ `docs/tien-do.md` để giữ file dưới 20 KB:

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| AC-CT | Chi tiết cặp và luồng lịch giao ↔ Vị thế, 13 AC (LOC-02.6 → .8, LOC-03.6, .7, POS-01.21, .22, SUP-06.10 → .14, VIE-01.5): nhu cầu tháng một khối, lịch sử gập, bảng PO gọn, khóa / mở khóa tại chi tiết, `open=` trên URL, ô Bảng điều khiển mở khung, nút lịch giao, Kế hoạch giao đọc URL, "Quay lại Vị thế"; sửa regex bộ lọc URL trang Vị thế; chỉ client, không SP | `DONE` (CI xanh, `npm test` 3320 PASS; đo bằng API giả; đã kiểm production 15 → 16/11 bằng tài khoản admin, gồm 375 px, tối, EN và lưu thật; còn chưa kiểm ẩn nút theo quyền, ghi ở 3l) | #133 → #136 | L12, L13, L14, L15 |
| UI7 | Tối ưu khung chi tiết cặp, 8 AC (POS-01.23 → .29, SUP-06.15): một thẻ lưới chồng đôi thay ba thẻ, bảng dự phóng 3 cột đóng mặc định và chỉ hiện ngày có sự kiện, bảng PO chồng ô, mục rỗng một dòng, thanh nhảy mục, khung trượt bỏ dòng tiêu đề nhóm, `add=1` dùng một lần; chỉ client, không SP | `DONE` (CI xanh, `npm test` 3355 PASS; production `ebc4f0e` 16/11: khung 1419 px ở 1536 × 730 px, trước 2672 px; không bảng nào cuộn ngang ở 375 / 768 / 1536 px) | #139, #140 | L15 |

## L26. 19/11/2026: nạp ngày chốt 18/11, nút Chuyển hàng ở chi tiết cặp (PR #179 → #182)
- Nạp bộ file ngày chốt 18/11: `HQ/TO/99000001` được ghi đè đúng một dòng, chuyển Đang đi đường; gợi ý mua BD vẫn 321 kg (không trừ hai lần). Bước Đã nhận chờ ngày chốt 20/11.
- PR #179 (`d6d3ed1`): BR-71 → BR-73, US-SUP-15 (25 AC), M14 bản 1.2. Chủ dự án chọn: mọi mức tồn, hai chiều, trần = tồn khả dụng, cảnh báo và xác nhận khi còn lại dưới mức Cảnh báo.
- PR #180 (`f441da5`): `usp_TransferRequest_Create` thêm `@ExpectedSentOutKg` (kiểm dưới khóa, lệch → 50409) và `@AuditContext`; chủ dự án chạy sau sao lưu; `test:db` 344 PASS, 1 skipped.
- PR #181 (`89ff0eb`): domain `manualTransfer.ts`, API `GET /transfer-requests/manual-options`, `POST /transfer-requests/manual`.
- PR #182 (`b97ee75`): nút và hộp thoại Chuyển hàng ở chi tiết cặp. Deploy run 44453588882.
- Kiểm production: khung VI 1476 / 1712 px, EN 1476 / 1788 px (không đổi); `TR261119-001` 1 kg BD → BD1 không phải xác nhận; `TR261119-002` 1 kg BD1 → BD2 có bước xác nhận, nhật ký `belowWarningConfirmed: true`; cả hai đã hủy, MOCK_SV không có TO.
- Đo lại `usp_Position_LoadSnapshot` (19/11, ngày chốt 18/11, chỉ đọc): 274 ms và 352 ms cũ là lần đầu sau khi tạo lại SP, gồm ~210 ms biên dịch. Các lần sau: 72 cặp 33 – 37 ms, một cặp 19 ms; ứng dụng production 274 lần gọi, trung bình 28 ms, cao nhất 104 ms. Execution plan: không cảnh báo, không tràn tempdb; SQL Server gợi ý chỉ mục `SnapshotDate` cho `fact_Inventory_Movement` (~2.200 dòng) và `fact_PO_Pending` (~1.200 dòng), không thêm vì chưa cần theo số đo.
- Execution plan truy vấn UserID của `sys_Refresh_Token` (19/11, chỉ đọc kế hoạch đã lưu, không chạy SP ghi): hai câu `UPDATE … WHERE UserID = @UserID AND RevokedAt IS NULL` (`usp_Auth_RevokeUserRefreshTokens`, nhánh dùng lại token của `usp_Auth_RotateRefreshToken`) quét cả bảng (1.177 dòng, 27 trang), 26 lần đọc, ~1,4 ms; không dùng `IX_Refresh_User` vì chỉ mục thiếu `RevokedAt` (admin 684 dòng, tra lại từng dòng đắt hơn quét). Không đổi; khi bảng lớn: chỉ mục lọc `WHERE RevokedAt IS NULL` hoặc dọn token hết hạn (cần số đo). Chưa rõ lần `RotateRefreshToken` cao nhất 140 ms (trung bình 16 ms, 407 lần).

Dòng bảng `DONE` chuyển từ `docs/tien-do.md` để giữ file dưới 20 KB:

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI8 | Khung chi tiết cặp trên điện thoại, 5 AC (POS-01.30 → .34): nhãn ngắn một dòng, dòng PO thành khối hai dòng, chân khung một hàng, thanh nhảy mục ≤ 44 px, bảng dự phóng hiện kg số nguyên; cắt thêm sau số đo production (ghi chú dự phóng sau nút xem bảng, mốc một dòng, thẻ Nhu cầu gọn); chỉ client, không SP | `DONE` (CI xanh, `npm test` 3395 PASS; production `4a3dc92` 16/11 ở 375 × 812 px: cuộn 1652 px, trước 2080 px; vùng nhìn 686 px, trước 630 px; EN tối 1748 px, sát trần 1750 px) | #142, #144, #145 | L16 |
| UI9 | Bảng điều khiển, 4 AC (VIE-01.6 → .9): tab "Tổng quan" / "Ma trận" (`?tab=matrix`), thẻ "Lịch NCC giao" theo ngày (ngày trước / sau / Hôm nay, gom theo NCC, trạng thái chuyến bằng `tripStatus`), bấm chuyến mở Kế hoạch giao đúng tuần (`weekStart` trên URL); chỉ client, không API mới | `DONE` (CI xanh; production 16/11: 16/11 có 3 chuyến 0.74 tấn, 14/11 có 6 chuyến 38.675 tấn trạng thái Trễ; không tràn ngang ở 375 / 768 / 1536 px) | #142, #143 | L16 |

## L27. 20/11/2026: kiểm BR-59 trên production, "Tài khoản của tôi" vào menu người dùng (PR #183 → #187)
- PR #183 → #186: tiến độ (PR #179 → #182, lịch nạp cho bước Đã nhận, đo `usp_Position_LoadSnapshot`, execution plan `sys_Refresh_Token`); chỉ tài liệu.
- Nạp ngày chốt 19/11 (ngày xuất 20/11) vào 19/11: server chặn đúng "Ngày xuất không được ở tương lai"; bộ ngày xuất 19/11 đã nạp #10507 → #10511.
- BR-59 trên production bằng tài khoản `FULL` (31 quyền, có `role.manage`, `user.create`, `user.update`, thiếu 4 mã `transfer-request.*`): ca A sửa vai trò `FULL` thêm `transfer-request.view`, ca B tạo vai trò `ZZBR59`, ca C đổi `demo_viewer` VIEWER → PLANNER đều 403 "Không được cấp hoặc gán quyền mà bạn không có" (ca C liệt kê đủ 4 mã), CSDL không đổi, nhật ký FAILURE #66097 → #66099. Giao diện cho chọn mọi mã nên chặn là ở server. Ca D (tạo tài khoản bằng `FULL`) chưa chạy: cần nhập mật khẩu tạm; lần chủ dự án thử tạo tài khoản `VIEWER` (UserID 9991) bằng admin nên không phải ca D.
- Tài khoản thử `VIEWER`, `zz_i18n_qa1`, `zz_rt_27379` không xóa được vì có nhật ký đăng nhập (`usp_User_Delete`, quy tắc 17/10/2026 giữ UserID trong nhật ký); cách đúng là khóa. Chủ dự án lập vai trò chỉ xem theo nhà máy `XEM_NM` (6 quyền, phạm vi nhà máy được gán 1494).
- PR #187 (`ad63b9b`): AC-LAY-02.7 → .10, chỉ client. Deploy run 44644346773, bundle `index-SkFILTee.js`; kiểm bằng `XEM_NM`.

## L28. 20/11/2026: module Báo cáo F10 (PR #189 → #200), deploy `de4630b`

- Chủ dự án yêu cầu module Báo cáo riêng, chọn đủ 5 báo cáo, Recharts, mã quyền mới `report.view`; duyệt đặc tả M15 "Duyệt theo đề xuất" (PR #189: BR-74 → BR-80, US-RPT-00 → 05, Q-124 → Q-129).
- B1 khung (PR #190): `report.view` 36 mã, seed 81 dòng, migration 011 (chủ dự án chạy sau sao lưu; `test:db` lộ test `schema.db` còn số quyền cũ, sửa kỳ vọng ở 817abc5), bảng màu `--chart-1…9` chủ dự án duyệt ảnh (Q-126).
- Mỗi báo cáo hai PR (SP rồi API + tab), hai luồng song song: R1 #192/#194, R2 #191/#193, R3 #195/#197, R5 #196/#198, R4 #199/#200. SP chạy lên CSDL sau khi chủ dự án duyệt từng lệnh; `test:db` 355 → 400 PASS; đo `STATISTICS IO`: mọi SP ≤ 45 ms trên demo.
- Đối chiếu chéo khi điều phối: R2 lấy C từ `fact_Inventory_SOH` khác R1 → gom về `readLatestSnapshotDate` (`usp_DataFreshness_Get`); nhãn trục bị Recharts ẩn ở khổ hẹp → `shortLabel` ở domain `reportPeriod`; e2e mỗi báo cáo phải có repository giả của mọi báo cáo khác (thiếu thì worker vitest chết im lặng, mất ca).
- Kiểm trên máy dev với CSDL thật (admin): R1 PO còn lại 295.791 kg, TO tách dòng nhà máy nhận và nhà máy cho; R2 kg và số phiếu; R3 MTD 132.913 / dự báo 190.756 = 69,7%, tuần đầu cờ "Gộp từ 01/10"; R5 43 dòng, tổng NCC = 295.791; R4 năm phiên bản tháng 10 của BD · Đá mịn. R4 lộ file dự báo tuần 50 (11/12/2026) gán vào tháng 11 (chờ chủ dự án, tiến độ 3l).
- Sự cố máy dev: lệnh `test:db` mẫu (chép rồi xóa `server\.env` bằng đường dẫn tương đối) chạy lại ở thư mục chính đã xóa mất `server/.env` gốc; dựng lại từ `.env.example` + biến `SQLCMD*`, chủ dự án điền login ứng dụng `premixtrack_v3_app`. Lộ ra `.env.example` sai `TRUST_PROXY=0` (server dừng), thiếu `DB_TEST_*`; `COOKIE_SECURE=true` chép từ production làm 3 ca `auth.e2e` hỏng → sửa ở PR tiến độ này. Mẫu lệnh mới dùng đường dẫn tuyệt đối, có chặn.
- Force-push PR #193 cần chủ dự án tự cho phép trong phiên con (lời chuyển qua điều phối không được chấp nhận); từ đó dặn phiên con merge `dev` vào nhánh thay rebase.
- Deploy `de4630b` run 44719913787 (chủ dự án cho phép): health UP, CSDL UP, giao diện có. Không cần chạy SQL thêm (migration 011, 7 SP đã ở CSDL dùng chung).
- Gỡ lần nạp Forecast nhầm #10062 (`Week 50 2026 … 11122026.xlsx`, gán tháng 11/2026, version 11/12/2026): chủ dự án xác nhận nạp nhầm và duyệt; sao lưu `PremixTrack_V3_truoc_go_tuan50.bak`, script bảo trì một lần (một transaction, kiểm đúng lần nạp, 65 dòng, không có lựa chọn file chốt hay lỗi chất lượng trỏ tới; chưa có SP gỡ lần nạp nên không đi qua SP) xóa 65 dòng `fact_Demand_Forecast` và lần nạp, nhật ký #68790 `import.forecast.revert`. Tháng 11 còn 1 phiên bản (06/11); production dùng chung CSDL nên sạch ngay.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (20/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| TR | F09 Đề nghị điều chuyển giữa các nhà máy (chủ dự án bổ sung 16/11/2026): BR-60 → BR-66, US-SUP-13 (11 AC), UF-17, M14; bảng `fact_Transfer_Request`, `cfg_System.TransferLeadDays`, 4 mã quyền (35 mã), 6 SP mới + 3 SP sửa; module `transfer-request` (6 đường dẫn), BR-62 trừ đề nghị SENT vào gợi ý mua ở tab Gợi ý (Q-081: Danh sách cần mua không trừ); tab "Đề nghị điều chuyển" ở màn Điều chuyển, hai mục gập sau nút ở chi tiết cặp, ô cấu hình | `DONE` (migration 009 và 9 SP chạy lên `PremixTrack_V3` 16/11 sau sao lưu; `test:db` 304 PASS; `npm test` 3618 PASS; production `814ad9d` 17/11 kiểm bằng PLANNER: đề xuất, chặn vượt dư, tạo, trừ gợi ý mua, xuất Excel, hủy đều đạt; chưa kiểm: khớp TO thật, ô cấu hình, VIEWER, ghi ở 3l) | #148 → #151, #153 | L18, L19 |
| NAP | Nạp dữ liệu (M03): kéo thả file HTML5 (B1), "Lấy từ ERP" bộ 5 file qua API MOCK_SV (B3: chỉ chọn ngày, server gọi `ERP_BASE_URL`, chống SSRF, không theo redirect, ≤ 20 MB, timeout 15 s, so SHA-256 xem trước ↔ ghi → 409), quét thư mục `IMPORT_RAW_DIR/<ddmmyy>/` ở máy chủ (B2: `realpath`, `lstat`, chỉ đọc); cả hai đi qua `PreviewDailySetService`/`ImportDailySetService`; AC-SUP-04.5 → .23, Q-090 → Q-094, Q-098, Q-099 `CONFIRMED`; không SP mới | `DONE` (CI xanh, `npm test` 3773 PASS; production 18/11: ba khối hiện đúng, thư mục báo "chưa có thư mục ngày", ERP báo "chưa cấu hình"; chưa ghi thật qua hai nguồn mới, ghi ở 3l) | #155, #158, #163, #164, #166 | L20, L22, L23 |
| KHG | Kế hoạch giao chế độ Tuần (thẻ theo ngày gom theo NCC, kéo thả HTML5 + "Dời sang ngày…", Hoàn tác), Tháng (gọi song song API tuần), `view=week|month|table` (mặc định Tuần), ô "Tìm nhanh màn hình" Ctrl K; US-DEL-03 (14 AC), US-LAY-07 (8 AC), Q-095 → Q-097 `CONFIRMED`; sửa tiêu đề theo chế độ (#159); không API, SP mới | `DONE` (CI xanh, `npm test` 3665 PASS; khung chi tiết cặp 1397 / 1700 px; production 18/11 kiểm bằng admin: Tuần, dời + Hoàn tác, Tháng → tuần, Ctrl K "vi the"/"delivery", không cuộn ngang 375 / 768 / 1280 px) | #156, #159 | L20 |
| GV2 | Tài liệu trả lời góp ý giảng viên `docs/chuyen-giao/TRA-LOI-GOP-Y-GIANG-VIEN.md` (8 câu: 1 ĐÃ CÓ, 7 MỘT PHẦN), Q-082 → Q-089 | `DONE` (chỉ tài liệu; Q-082 → Q-088 chờ chủ dự án/giảng viên) | #157 | L20 |
| TOC | Cột cố định Số TO 120 → 160 px; ô cố định `overflow-hidden` + `title` khi bị cắt (DataTable) | `DONE` (production 18/11: 20/20 ô không bị cắt, số TO dài nhất 112 px; khung chi tiết cặp 1443 / 1748 px) | #160 | L20 |
| PHIEN | Khóa liên tab khi làm mới phiên (Web Locks `premixtrack.auth.refresh` bọc trong `singleFlight`), AC-ALL-03.7, .8; Q-106 giữ nguyên cho bản nộp | `DONE` (CI xanh, `npm test` 3873 PASS; chưa thử Safari, Firefox) | #168 | L24 |
| UI10 | Giao diện theo bản mẫu: token bo góc, bóng, `brand.config.ts`, `lucide-react` (AC-ALL-06.27 → .31); khung chi tiết cặp về trần, nhãn mức cách thanh ≥ 8 px (AC-POS-01.27, .35); liên kết "Xem tất cả TO" sang `/transfers?search=` (AC-POS-01.36, .37); chỉ client, không SP | `DONE` (CI xanh, `npm test` 3903 PASS; production `daf5ae3` 18/11: VI 1476 / 1712 px, EN 1536 px 1476 px, trần 1500 / 1750 px; tìm `3900601` ra 5 TO) | #169, #170, #171 | L24 |
| UI11 | Thanh nhảy mục của khung chi tiết cặp hiện mã nhà máy · mã NL — tên từ 640 px (AC-POS-01.38); chỉ client | `DONE` (production `ab151ce`: VI 1476 / 1712 px, EN 1476 / 1788 px) | #173 | L25 |

## L29. 21/11/2026: đợt giao diện theo yêu cầu chủ dự án (PR #203 → #208), deploy `acc8436`

- Dọn phiên: lưu trữ 18 phiên con đã xong, gỡ 17 worktree (kiểm trước: sạch, HEAD đã vào `dev`), xóa 47 nhánh cục bộ đã merge; giữ phiên MOCK_SV (repo khác) và nhánh trên GitHub.
- #203 nút "Chi tiết" ở Lịch sử nạp: khung cảnh báo vẽ cuối trang (y 1.474 / khung 695 px) nên trông như không bấm được; hook `useRevealOnOpen` cuộn tới, focus tiêu đề, Đóng trả focus về nút (AC-SUP-08.4). CI lần đầu đỏ vì test import module client có `react` (CI server không cài thư viện client) → tách `revealLogic.ts`.
- #204 icon màn đăng nhập như FE (người, ổ khóa, nút mắt, icon nút Đăng nhập; `Field` có `leadingIcon`/`trailing`, AC-ALL-01.5). #205 logo dọc nền tối là ảnh khác bố cục (978×624 → 180×115) nên lệch bản sáng; dựng lại từ logo màu (chim vàng, chữ trắng, 1020×826 → 180×146), chủ dự án chọn qua ảnh so sánh (AC-ALL-06.32). Ảnh trong `public/` cùng tên nên Cloudflare giữ bản cũ (`max-age=86400`); chủ dự án chọn chờ 24 giờ, không thêm mã phiên bản.
- #206 chân thanh bên hai nút gọn (chủ đề vòng Theo máy → Sáng → Tối, ngôn ngữ) và nút toàn màn hình chỉ icon (chế độ bố cục trong trang như FE, không Fullscreen API; Esc thoát; AC-LAY-06.2 → .6).
- #207 Bảng điều khiển một màn hình như FE; chủ dự án chọn cột giữa "Cặp cần xử lý ngay" (`urgentPairs`, `levelShares` tính ở domain, % theo phần dư lớn nhất). Đề bài điều phối ghi nhầm "ma trận đã có ở Vị thế"; phiên con phát hiện và giữ tab "Ma trận", đúng ý chủ dự án. Kiểm với CSDL thật lộ nhãn cờ đè tên nguyên liệu (API giả không có cặp nhiều cờ) → #208 cho cờ xuống dòng.
- Deploy 21/11: `0cc9d43` (44853292345), `54ccb73` (44881110897), `b58d978` (44882520456), `acc8436` (44885699790). Kiểm production bằng Admin User qua Chrome của chủ dự án (production sau Cloudflare Access, trình duyệt tích hợp không qua được, không nhập gì).
- #210 cố định phần đầu khi cuộn và nút về đầu/cuối trang (AC-LAY-06.7 → .12): khung bảng có `overflow-x-auto` nên `sticky` của tiêu đề không bám trang; phiên con giữ một thanh cuộn, tiêu đề cột dịch `translateY` theo mép dưới phần đầu. Điều phối chạy nhánh PR với CSDL thật, lộ khe hở ~60 px ở toàn màn hình (offset vẫn cộng 52 px thanh trên) → sửa ở f409dbe cùng Kế hoạch giao và bảng viết tay. Lưu ý đo: `getBoundingClientRect` của `<th>` không tính `transform`, phải dựa ảnh chụp. Deploy `cca0291` (44890355015).
- Dọn lần hai: lưu trữ 6 phiên con (#203 → #210), gỡ 6 worktree (một bị server Vite cổng 5191 của phiên đã xong giữ file, dừng tiến trình rồi xóa), xóa 12 nhánh cục bộ đã merge; repo chỉ còn `dev`.

## L30. 22/11/2026: thông báo nổi + chuông (PR #212), bảng Vị thế theo FE (PR #213 → #217), deploy `2934bc7`

- #212 thông báo nổi + chuông (AC-LAY-06.13 → .22): chủ dự án chọn "Tự làm, như FE", phạm vi khung chung + Kế hoạch giao; tin nhắn là hàm `(t) => chữ` để đổi theo VI/EN. Deploy `19113a6` (44905177361).
- Bảng Vị thế làm theo vòng, mỗi vòng điều phối dựng bản xem thử (artifact) cho chủ dự án duyệt rồi giao cùng một phiên con. #213 thứ tự cột như FE, 3 cột gộp, vạch màu mức, bộ Gọn tự chỉnh (`columnPrefs` v2). Điều phối phát hiện nhãn "Dự báo/ngày" của FE thực ra là số dùng để tính (`usedDaily`, BR-08), nên V3 ghi tách "Thực tế · Kế hoạch" và in đậm số được dùng (so với `dailyKg`, không tự so sánh).
- #214 gộp thêm (SOH + Khóa · Khả dụng, Dự báo + Ngưỡng %, hai mốc ngày), tiêu đề hai dòng, menu ▾ cho khóa sắp xếp phụ (đổi chung `DataTable`, ô tiêu đề cố định lên z-25). Chủ dự án muốn đặt tên cột tháng trước là "MTD T10.2026"; điều phối chỉ ra đó là tiêu hao cả tháng, chốt "Tiêu hao T10.2026" và "MTD T11.2026". Thứ tự cột cung ứng: Đi đường → Giao 7 ngày → PO chưa giao → Ngày được bảo vệ → Đặt muộn nhất · Hàng về trước.
- #215 ô SOH: chỉ số khi không khóa, chip ổ khóa + chip khả dụng khi có khóa; `LevelBadge` thêm `compact`, mọi dòng 52 px. Đề xuất đưa Mức vào ô SOH bị chủ dự án bác (chỉ là dời cột), bỏ.
- #216 màu mức như FE (nhãn nền nhạt có viền, thẻ đếm, nền dòng Nguy cấp/Cảnh báo) qua token `brand.css`, áp chung mọi màn; đo `getComputedStyle` trên production khớp rose-50/rose-700/red-50, amber-700/amber-50. #217 ngày hết hàng là chip cùng màu mức (theo `level` server trả, không "còn n ngày").
- Kiểm: #213 → #216 chạy nhánh PR với CSDL thật ở máy dev (chép `.env` vào worktree bằng lệnh có chặn thư mục chính, `launch.json` sửa tạm rồi hoàn nguyên); #217 chỉ kiểm sau deploy. Deploy 22/11: `efc185d` (44994200808), `6c75dc6` (44997813874), `875f94f` (45001231670), `b273912` (45002772510), `2934bc7` (45004316790); kiểm production bằng Admin User qua Chrome của chủ dự án.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (22/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| TO-ERP | Đồng ý tạo TO (US-SUP-14, BR-67 → BR-70, 30 AC, Q-107 → Q-118): chi tiết cặp → đề nghị → Hủy hoặc Đồng ý → MOCK_SV sinh số TO → đồng bộ về V3, dòng thời gian; migration 010, 4 SP mới, 4 SP sửa; gợi ý mua trừ hàng đang đi đường (Q-110) | `DONE` (`test:db` 333 PASS, `npm test` 4081 PASS; production `b93f688`: `TR261118-001` → `HQ/TO/99000001`, 1 kg HG → BD, gợi ý 322 → 321, dư 1.461 → 1.460; nạp ngày chốt 18/11: TO ghi đè đúng dòng, thành Đang đi đường, gợi ý không trừ hai lần; còn bước Đã nhận, ghi ở 3l) | #174 → #177 | L25, L26 |
| CHG | Nút Chuyển hàng ở chi tiết cặp (US-SUP-15, BR-71 → BR-73, 25 AC): mọi mức, hai chiều Chuyển đi / Nhận về, trần = tồn khả dụng − SENT đi − TO Created đi, xác nhận khi còn lại dưới mức Cảnh báo; `usp_TransferRequest_Create` thêm `@ExpectedSentOutKg` (lệch → 409), `@AuditContext`; API `manual-options`, `manual` | `DONE` (`test:db` 344 PASS; production `b97ee75`: khung VI 1476 / 1712 px, EN 1476 / 1788 px; `TR261119-001` không phải xác nhận, `TR261119-002` có xác nhận, nhật ký `belowWarningConfirmed`; cả hai đã hủy, MOCK_SV không có TO) | #179 → #182 | L26 |
| UI12 | "Tài khoản của tôi" rời thanh bên và ngăn kéo, thành dòng đầu menu người dùng (AC-LAY-02.7 → .10, sửa AC-LAY-02.6); `/home` giữ trong `MENU` (cờ `sidebar: false`) để Ctrl K, breadcrumb vẫn dùng; chỉ client | `DONE` (CI xanh; production `ad63b9b` 20/11 bằng `XEM_NM`: thanh bên không còn nhóm Cá nhân, menu người dùng có dòng đầu Tài khoản của tôi đánh dấu trang hiện tại, không cuộn ngang 1536 px; chưa đo 1536 px nền tối) | #187 | L27 |
| RPT | F10 Báo cáo (chủ dự án yêu cầu và duyệt 20/11/2026): M15, US-RPT-00 → 05 (50 AC), BR-74 → BR-80, Q-124 → Q-129 `CONFIRMED`; quyền `report.view` (36 mã; migration 011), trang `/reports` 5 tab: R1 Lịch nhập, R2 Nhập theo NCC, R3 Tiêu hao, R4 Biến động dự báo, R5 Theo dõi PO; Recharts 3.10.1 (chờ giảng viên, GV-17), 9 màu `--chart-*` (Q-126, chủ dự án duyệt ảnh 20/11); 7 SP `usp_Report_*` chỉ đọc; ngày chốt C chung qua `readLatestSnapshotDate` | `DONE` (migration 011 và 7 SP chạy lên `PremixTrack_V3` 20/11, chủ dự án duyệt; `test:db` 400 PASS; `npm test` 4555 PASS; mỗi SP ≤ 45 ms trên demo; cả 5 tab đối chiếu khớp CSDL trên máy dev, nhãn trục đủ ở 375 px; production 20/11 bằng Admin User: 5 tab tải được, số liệu khớp máy dev, không lỗi console) | #189 → #200 | L28 |

## L31. 25/11/2026: tên viết tắt NCC (PR #219), migration 012, deploy `010c07d`

- Chủ dự án đề xuất tên ngắn NCC để hiện ở Kế hoạch giao, Đề nghị mua. Điều phối đưa hai phương án (A: cột `ShortName` trong `dim_Supplier`, sửa ở Danh mục; B: tự cắt tên ở giao diện); chủ dự án chọn A vì về sau thêm NCC vẫn nhập dễ (Q-130).
- #219: migration 012 (cột NULL, CHECK không rỗng sau cắt khoảng trắng, UNIQUE có lọc `WHERE ShortName IS NOT NULL`; tạo chỉ mục bằng SQL động vì batch phải biên dịch được trước khi cột tồn tại, cần `QUOTED_IDENTIFIER ON`), SP `usp_Supplier_UpdateShortName`, 6 SP đọc sửa, `SupplierLabel` dùng chung ở client.
- `test:db` lần đầu 2 FAIL: SP có `SET XACT_ABORT ON` + `THROW` hủy luôn transaction bao ngoài của test ("Transaction has not begun"), và một ca đếm cứng số dòng. Phiên con tách mỗi ca lỗi ra transaction riêng (1bca30f); chạy lại 408 PASS, 1 skipped.
- Chủ dự án duyệt chạy SQL 25/11: sao lưu `/var/opt/mssql/backups/PremixTrack_V3_truoc_012.bak` (4417 trang), migration 012, 7 SP, truy vấn kiểm 1/1/1/1. Kiểm nhánh PR trên máy dev với CSDL thật; không lưu tên thử vì CSDL dùng chung production.
- Deploy `010c07d` (45538456471); production bằng Admin User qua Chrome của chủ dự án: health, CSDL UP, Danh mục có cột Tên viết tắt, 14 NCC đều trống, chờ chủ dự án nhập.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (25/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI13 | Đợt giao diện theo yêu cầu chủ dự án 21/11: nút "Chi tiết" ở Lịch sử nạp cuộn tới khung và chuyển focus (AC-SUP-08.4, #203); màn đăng nhập có icon người, ổ khóa, nút mắt hiện/ẩn mật khẩu (AC-ALL-01.5, #204); logo dọc nền tối dựng lại từ logo màu, chim vàng chữ trắng, cùng 180×146 (AC-ALL-06.32, #205); chân thanh bên còn hai nút gọn (chủ đề vòng Theo máy → Sáng → Tối, ngôn ngữ) và nút toàn màn hình chỉ icon ở mọi trang, Esc thoát (AC-LAY-06.2 → .6, #206); Bảng điều khiển một màn hình như FE: 6 thẻ, Lịch NCC giao, "Cặp cần xử lý ngay" (chủ dự án chọn, `urgentPairs` tính ở domain), vòng Cơ cấu mức cặp bằng SVG, ma trận giữ ở tab "Ma trận" (AC-VIE-01.10 → .12, #207, #208); chỉ client và domain dashboard, không SP | `DONE` (CI xanh từng PR; `npm test` 4608 PASS trên dev sau gộp; production `acc8436` bằng Admin User: nút Chi tiết vào khung nhìn và trả focus, Bảng điều khiển cao 869 / 869 px, nhãn cờ không đè chữ, toàn màn hình bật và Esc thoát; logo mới bị Cloudflare giữ bản cũ tới 24 giờ, chủ dự án chọn chờ) | #203 → #208 | L29 |
| UI14 | Cố định phần đầu khi cuộn (thanh lọc, hàng thẻ, tiêu đề cột) qua `StickyHeaderRegion` + `StickyTableFrame` gắn trong `DataTable` và các bảng viết tay, một thanh cuộn trang, tiêu đề cột dịch theo phần đầu; nút nổi về đầu/cuối trang `ScrollJumpButtons` (mờ 0,35, ẩn sau 2,5 s đứng yên) trong `AppLayout`; áp dụng mọi trang, cả toàn màn hình (AC-LAY-06.7 → .12); chỉ client | `DONE` (CI xanh; máy dev với CSDL thật: Vị thế và Kế hoạch giao (Bảng) đúng ở chế độ thường và toàn màn hình sau khi sửa khe hở ~60 px ở toàn màn hình; production `cca0291` bằng Admin User: Vị thế đầu bảng đứng yên, nút cuộn có; chưa tự đo Phân quyền, Lịch sử nạp) | #210 | L29 |

Bổ sung 25/11/2026 (chiều): #221 tab Danh sách TO mở ra tick sẵn "Chỉ đang đi đường" (AC-LOC-04.5). Điều phối chốt trước khi giao: mở kèm `?search=` thì không tick, vì liên kết "Xem tất cả TO" ở chi tiết cặp và tìm số TO cần thấy cả TO đã nhận; ô tick vẫn đếm trong "Bộ lọc (n)" để màn hẹp biết danh sách đang bị giới hạn. Kiểm trên CSDL thật lần đầu bị chặn vì phiên đăng nhập là của từng tab (chủ dự án đăng nhập ở tab khác không dùng được), chủ dự án đăng nhập lại trong tab nhóm Claude. Deploy `84078b3` (45607146426); production bằng Admin User: tick sẵn 1 TO, `?search=3800110` không tick 3 TO.

## L32. 25/11/2026: R4 Biến động dự báo làm lại (PR #223 → #225), bảng lấp màn hình (PR #226), deploy tới `ba76d0d`

- Chủ dự án gửi ảnh sheet PV_COMPARE và muốn R4 giống vậy, là tab đầu. Điều phối dựng bản xem thử bằng số liệu thật (đọc bằng truy vấn) và phát hiện mỗi lần nạp Forecast chỉ có một tháng, nên R4 cũ (nhóm theo tháng) gần như trống: tháng 11 chỉ có 1 bản. Chủ dự án duyệt 5 đề xuất: so theo lần nạp xuyên tháng (sửa BR-79, Q-131; bản nhiều tháng lấy tháng sớm nhất), bỏ biểu đồ theo nhà máy, đường biến động cũ → mới, trước bằng 0 hoặc trống thì chip "Mới" không có %, không làm dòng EACH. Quy ước ô trống tính như 0 khi so (ghi ở Q-131).
- #223: `usp_Report_ForecastVersions` mới, `usp_Report_ForecastChanges` đổi tham số (`@VersionDates` CSV, `STRING_SPLIT` 2 tham số), tính ở domain. Đổi chữ ký SP làm R4 bản đang chạy lỗi tới khi deploy, nên chủ dự án duyệt chạy SP, `test:db` (408 PASS), merge, deploy liền một lượt (`b476ab6`, 45629976135).
- #224: chủ dự án thấy đường biến động ngược chiều cột ngày (mới bên trái). Điều phối đề xuất đảo cột thành cũ → mới thay vì đảo đường (bản mới sát cột So sánh, đường đi lên là tăng); thêm chú thích từng chấm. Deploy `21f0811` (45633776771) lộ lỗi: thứ tự cột đã lưu trong localStorage (`columnPrefs`, có khóa `date:*`) đè thứ tự mới, lần nạp mới sẽ bị đẩy về cuối. #225 thêm cờ `dynamic` cho cột (không lưu, không ẩn, không kéo; luôn một khối trước cột tĩnh khai báo sau nó). Deploy `87f39b8` (45635874497).
- #226: chủ dự án báo tiêu đề cột nháy khi cuộn ở hầu hết các trang. Nguyên nhân: #210 dời `<th>` bằng `translateY` trong sự kiện scroll, trình duyệt cuộn ở luồng riêng nên tiêu đề trễ một khung hình. Chủ dự án chọn cách bảng lấp phần màn hình còn lại, tiêu đề `sticky` CSS trong khung cuộn (như FE). Phiên con chỉ đo được 1536×639; điều phối đo thêm ở khung Browser (giả lập 1900×950, 1536×870, 375 px) trên 11 trang. Cần `contain: size` ở khung bảng, không thì bảng dài đẩy chiều cao cả chuỗi flex. Deploy `ba76d0d` (45643996870).
- Kiểm production mỗi lần bằng Admin User qua Chrome của chủ dự án. Đăng nhập localhost là theo từng tab (chủ dự án phải đăng nhập lại trong tab nhóm Claude hoặc khung Browser).

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (25/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI15 | Thông báo nổi (toast, góc dưới phải, tự ẩn) + chuông thông báo ở thanh trên (huy hiệu chỉ hiện khi > 0), chữ theo ngôn ngữ đang chọn; áp cho Kế hoạch giao (lưu kế hoạch) và cảnh báo vượt PO BR-48 vào chuông thay khối chen giữa trang (AC-LAY-06.13 → .22); chủ dự án chọn "Tự làm, như FE", phạm vi "Khung chung + Kế hoạch giao"; chỉ client | `DONE` (CI xanh; production `19113a6` bằng Admin User: chuông có ở thanh trên, Kế hoạch giao không còn khối thông báo; chưa bấm Lưu trên production vì ghi dữ liệu thật) | #212 | L30 |
| UI16 | Bảng Vị thế theo FE (chủ dự án duyệt bản xem thử 22/11): thứ tự cột như FE, gộp ô (SOH + Khóa · Khả dụng, MTD + ngày chạy máy, Dự báo + Ngưỡng %, Tiêu hao/ngày + Thực tế · Kế hoạch in đậm số được dùng, DOI + Ngày hết hàng, Đặt muộn nhất + Hàng về trước), 13 cột Đầy đủ / 10 cột Gọn, tiêu đề hai dòng ghi tháng theo ngày chốt (T10.2026, MTD T11.2026), khóa sắp xếp phụ gom vào menu ▾ (đổi chung `DataTable`), bộ Gọn tự chỉnh (ô Gọn từng cột, lưu ở `columnPrefs` v2); ô SOH chỉ số khi không khóa, chip ổ khóa + chip khả dụng khi có khóa; màu nhãn mức, thẻ đếm, nền dòng Nguy cấp/Cảnh báo như FE qua token `brand.css` (nhãn mức đổi chung mọi màn); ngày hết hàng là chip cùng màu mức; mỗi dòng đúng 2 dòng chữ (AC-POS-01.39 → .66); chỉ client + danh sách khóa sắp xếp server | `DONE` (CI xanh từng PR, `npm test` 4717 PASS; máy dev với CSDL thật cho #213 → #216: thứ tự cột, sắp theo khóa phụ, chip khóa, màu; production `2934bc7` bằng Admin User: 13/10 cột, dòng cao 52 px, màu nhãn và nền dòng khớp mã màu FE, 14/14 dòng Nguy cấp/Cảnh báo có chip ngày hết hàng; #217 chỉ kiểm trên production) | #213 → #217 | L30 |

## L33. 25 → 26/11/2026: nhóm A giao diện từ mockup (PR #228 → #231), deploy `0010298`

- Chủ dự án đưa một mockup HTML (13 màn hình). Điều phối đối chiếu với V3: phần lớn đã có (Ctrl K, chuông, thông báo nổi, màu mức FE, ngăn chi tiết cặp, ma trận, dòng thời gian TO). Rút 10 đề xuất giữ 3 màu LHU, chia nhóm A (trước đóng băng) và B (cần API/SP, để sau), kèm danh sách không lấy (logo chuyển màu, emoji làm icon, sửa ShortName thẳng trong bảng, Vị thế 8 cột, Tailwind từ `gstatic`). Chủ dự án duyệt nhóm A.
- Ba phiên con chạy song song trên các file khác nhau: #230 biểu đồ dự phóng (Recharts, dữ liệu server, `accessibilityLayer`); #228 thanh lưu nổi, cột hôm nay theo `todayIn(timeZone)`; #229 đăng nhập chia đôi, chú giải làm mờ chuỗi khác. Gradient vướng AC-ALL-06.1 (chỉ một gradient): chủ dự án duyệt hai ngoại lệ `--login-hero` và `--weekend-hatch`, #231 làm ô Chủ nhật gạch chéo.
- Phiên con từ chối dùng mật khẩu do điều phối chuyển (lời cho phép phải do chủ dự án nói trong phiên đó), chủ dự án tự đăng nhập từng khung Browser. Điều phối không nhập mật khẩu trên production; tab nhóm Claude phải tải lại sau khi chủ dự án đăng nhập mới nhận phiên. Rê chuột giả bằng JS không kích hoạt chú giải (React cần sự kiện chuột thật), kiểm bằng `hover` thật.
- Merge #228, #230, #229, #231 (CI xanh, không xung đột), deploy một lần `0010298` (45668422923). Production bằng Admin User: đăng nhập chia đôi, biểu đồ 240 px 2 đường, "T5 26/11 Hôm nay", 10 ô Chủ nhật gạch chéo, R2 làm mờ chuỗi khác.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (26/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| NCC1 | Tên viết tắt NCC (Q-130, chủ dự án chọn phương án A 25/11): cột `dim_Supplier.ShortName` NVARCHAR(30) NULL, CHECK không rỗng, UNIQUE có lọc (migration 012); SP mới `usp_Supplier_UpdateShortName` (cắt khoảng trắng, rỗng → NULL, 400/404/409, nhật ký `supplier.update`), 6 SP đọc trả thêm cột; `PATCH` NCC; Danh mục có cột, lọc Chưa có / Đã có, hộp "Sửa NCC"; Kế hoạch giao, Đề nghị mua, lịch giao hiện tên ngắn (rê chuột thấy tên đầy đủ, chưa có thì dùng tên đầy đủ), Excel Đề nghị mua thêm cột (AC-ADM-05.6 → .8, AC-SUP-06.16, AC-SUP-07.11) | `DONE` (`test:db` 408 PASS sau khi tách ca lỗi khỏi transaction thử; CI xanh; production `010c07d` bằng Admin User: cột Tên viết tắt có ở Danh mục, 14/14 NCC chưa nhập; chưa lưu tên thử vì CSDL dùng chung production) | #219 | L31 |
| TO1 | Tab Danh sách TO mở ra tick sẵn "Chỉ đang đi đường" (chủ dự án yêu cầu 25/11), "Bộ lọc (1)" đếm ô này; mở kèm `?search=` (liên kết "Xem tất cả TO" ở chi tiết cặp, tìm số TO) thì không tick để không giấu TO đã nhận; hàm thuần `defaultInTransitOnly` (AC-LOC-04.5); chỉ client | `DONE` (CI xanh, `npm test` 4755 PASS; máy dev với CSDL thật 3 ca; production `84078b3` bằng Admin User: mở `/transfers` tick sẵn, 1 TO đang đi đường; `?search=3800110` không tick, 3 TO) | #221 | L31 |

## L34. 26/11/2026: nhóm B giao diện từ mockup (PR #233 → #235), deploy `40d54e7`

- Chủ dự án duyệt làm tiếp nhóm B. Ba phiên con: #233 thẻ tóm tắt Tồn bị khóa (SP mới `usp_Block_Summary`), #234 thẻ Ngày chốt có giờ nạp từng file + số đếm cạnh mục thanh bên (SP mới `usp_Nav_Counts`; `data-freshness` dùng lại `usp_Import_GetLatest`), #235 bước trạng thái Đề nghị mua (chỉ client). B10 tab kiểu nút gộp chưa làm.
- Hai SP là SP mới, bản production đang chạy không gọi, nên chạy trước deploy an toàn (khác R4 đổi chữ ký SP). Chủ dự án duyệt chạy; `test:db` 409 PASS (#233), 410 PASS (#234) bằng bản `.env` chép có chặn thư mục chính.
- Bước trạng thái theo đúng BR-27: không có bước "Đã tạo" (tạo ra đã là SENT); EXPIRED, CANCELLED là nhánh kết thúc; chỉ hiện dữ liệu API có (thời điểm tạo, số PO).
- Đăng nhập khung Browser của phiên con mất mỗi khi phiên dừng (app tắt server, đóng khung); chủ dự án nên nhắn "đã đăng nhập" thẳng vào phiên con.
- B10 (#237): `ui/Tabs` đổi sang nhóm nút gộp (khung `surface-muted`, tab chọn nền `surface` + `shadow-card` + chữ đậm), AC-ALL-06.33 mới. Deploy `29ff270` (45724779625) rồi kiểm production: màn có cha `flex-col` (Báo cáo, Danh mục, Điều chuyển) kéo khung 1386 px dù tab chỉ 526 px, vì `align-self: stretch` thắng `inline-flex`; #238 thêm `w-fit`, deploy `414c632` (45726024030), 7 màn 180 → 681 px. Lỗi này test tĩnh không bắt được.
- #240 (chủ dự án yêu cầu): 4 ca test `not.toMatch` có ký tự backspace thật (0x08) thay cho `\b` nên luôn qua: `permissionMatrix` (DELETE), `purchaseNeedSqlContract` (DROP), `transferSql` (MASTER), `uiComponents` dòng 234 (màu ngữ nghĩa ở nhãn mức). Sửa thành `\b`, cả 4 vẫn PASS; thêm `noControlChars.test.ts` quét file văn bản git theo dõi (thử trên bản `dev` cũ bắt được). Nguyên nhân: chèn mã bằng script, `\b` trong chuỗi JS là ký tự xóa lùi. Không deploy (chỉ test).
- Merge #233, #234 (localhost CSDL thật: Vị thế 9, chip Chốt 21/11, thẻ 1 / 9,000 kg / 6), #235; deploy một lần `40d54e7` (45722187100). Production bằng Admin User: đủ 4 mục; 5 đề nghị đều CANCELLED nên SENT, MATCHED chỉ kiểm bằng dữ liệu giả.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (26/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| RPT4 | R4 Biến động dự báo làm lại theo sheet PV_COMPARE (chủ dự án duyệt bản xem thử 25/11): so các lần nạp Forecast xuyên tháng (BR-79 sửa, Q-131), chọn tay ngày nạp (mặc định 6 gần nhất), so sánh hai bản chọn được (mặc định cuối và kế cuối), %, chênh kg, chip "Mới", hàng "Tổng đang lọc", đường biến động có chú thích từng chấm; cột ngày cũ → mới; tab đầu của Báo cáo; bỏ biểu đồ theo nhà máy và nhãn "đang dùng"; cột ngày là cột động, không lưu thứ tự (#225) | `DONE` (2 SP chạy 25/11, chủ dự án duyệt; `test:db` 408 PASS; production `87f39b8` bằng Admin User: tổng 840.970 so 922.003, −8,8%, cột 02/10 → 06/11 dù trình duyệt còn thứ tự cũ đã lưu; chưa đo chế độ tối) | #223 → #225 | L32 |
| UI17 | Tiêu đề cột hết nháy: bỏ JS dời `<th>` theo sự kiện scroll (#210), tiêu đề `sticky` CSS trong khung bảng cuộn hai chiều; từ 768 px bảng lấp phần màn hình còn lại, phân trang ở đáy, một thanh cuộn dọc; dưới 768 px cuộn theo trang (sửa AC-LAY-06.7 → .12); chỉ client | `DONE` (CI xanh; điều phối đo 11 trang ở 1900×950, 1536×870, 375 px trên CSDL thật: tiêu đề đứng yên, cột ghim đúng, không cuộn chồng; production `ba76d0d`: Vị thế cuộn bảng 600 px tiêu đề giữ 295 px; Bảng điều khiển dư 8 px cuộn; toàn màn hình mới thử ở Tài khoản; chưa đo chế độ tối) | #226 | L32 |

## L35. 27/11/2026: thu gọn khối ở 3 tab Báo cáo (PR #242), toàn màn hình nhường chỗ cho bảng (PR #244), deploy `09f17d6`

- Chủ dự án muốn có thêm chỗ cho dữ liệu khi toàn màn hình, chọn làm cả nhóm Báo cáo (ngày đóng băng code). Điều phối tự làm trên `feat/ui-thu-gon-bao-cao`.
- `ui/Card` thêm `collapsible`, `summary`, `open`, `onOpenChange`: thân chỉ ẩn bằng `hidden` nên bộ lọc, biểu đồ giữ trạng thái. `AppLayout` đưa trạng thái toàn màn hình xuống trang qua `FullscreenContext`; `useCollapsibleOpen` đóng khi vào, mở khi thoát. Lịch nhập điều khiển từ ngoài để ẩn cả ô PO còn lại và về lưới 1 cột.
- CI lần 1 đỏ: khóa i18n `hide`/`show` mới trùng khóa thanh bên, test AC-LAY-01.6 đếm theo tên khóa; đổi thành `foldBlock`/`unfoldBlock`, giữ nguyên test.
- Chèn test bằng script lại làm mất dấu gạch chéo ngược trong regex (`s*`, `Cards+`); phát hiện khi đọc lại, sửa bằng Edit trước khi chạy test.
- Còn lại: ở Theo dõi PO bộ lọc nhà máy dùng chung nằm trong khối Tóm tắt; khối gọn thì phải mở lại để đổi.
- Deploy `c66cc81` (46009521090). Production bằng Admin User: Biến động dự báo 191 → 54 px ("6 lần nạp · So sánh 06/11 với 30/10"), Theo dõi PO 543 + 468 → 54 + 54 px, Lịch nhập 419 → 54 px và ô PO còn lại ẩn; Esc mở lại đủ.
- Chủ dự án làm rõ ý: toàn màn hình phải cho bảng chiều cao lớn nhất, ở mọi module (#244). `PageHeader` khi toàn màn hình còn một dòng (tiêu đề `text-base`, ẩn mô tả) kèm nút thoát; `FullscreenExitContext.claim` để AppLayout bỏ hàng nút thoát riêng (màn không có PageHeader vẫn giữ); đệm 24 → 8 px, khoảng cách 16 → 8 px qua `group-data-[fullscreen]/app:` để chuỗi lớp tĩnh của `<main>` (4 test bố cục khóa) giữ nguyên. AC-LAY-06.23 (nhóm 06 là toàn màn hình; 07 là Tìm nhanh).
- Chủ dự án gửi mật khẩu trong chat cho phép đăng nhập localhost; điều phối dùng trong phiên, không lưu, chỉ đọc CSDL. Đo 8 màn ở 1707×772: bảng cao thêm 80 → 100 px (Vị thế 7 → 9 dòng). Deploy `09f17d6` (46018770308), production khớp localhost trong 1 px.
- Dọn dẹp (chủ dự án yêu cầu): lưu trữ 14 phiên con (12 có PR #212 → #235 đã merge, Side chat, MOCK_SV); xóa 12 worktree cũ trong `.claude/worktrees/` sau khi kiểm không có thay đổi dở, commit đã nằm trong `origin/dev` (`merge-base --is-ancestor`, phần lớn là detached HEAD), không có bản `.env` chép; xóa 45 nhánh cục bộ đã merge bằng `git branch -d` (máy chỉ còn `dev`; nhánh trên GitHub giữ nguyên). Thư mục chính và `server/.env` không đổi.
- Hàng tổng Vị thế (#247, chủ dự án duyệt phương án sau khi điều phối phân tích hàng tổng của bảng Excel theo dõi vị thế: `SUBTOTAL(9, …)` chỉ cộng dòng đang hiện, tỷ lệ tính lại từ tổng `K16/L16`, `I16/(L16/28)`; không chép số 21 gõ cứng, ô chia 0 ra 267960000%, quy tắc Arrange More ngoài đặc tả). Phát hiện BR-37 (nhịp ngày lịch, dải ±10) đã CONFIRMED từ 18/10 nhưng bản 3 chưa có hàm: chép `usageVsForecast.ts` từ FE kèm test. `GET /position/summary` dùng chung bước lọc với `GET /position` (service lọc trong bộ nhớ nên không đổi SQL); `DataTable` thêm `summaryLabel`/`Column.summary`, hàng dính dưới tiêu đề đo bằng ResizeObserver. Mặc định sắp nhà máy rồi mã NL. AC-POS-01.54 → .57 đã dùng nên đánh số .69 → .71 (script chỉ đổi dòng mới thêm).
- CI #247 lần 1 đỏ: e2e `position.e2e.test.ts` vẫn khẳng định mặc định mức nặng trước (điều phối chỉ chạy `tests/unit`); sửa theo mặc định mới, giữ kiểm `sort=level`, thêm ca e2e summary (khớp meta, lọc CRITICAL 4, 401/403); `npm test` 4900 PASS. Deploy `840da51` (46030561222), production khớp localhost.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (27/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI18 | Nhóm A giao diện từ mockup chủ dự án đưa (điều phối chọn 10 đề xuất, giữ 3 màu LHU; chủ dự án duyệt nhóm A 25/11): biểu đồ dự phóng 28 ngày ở chi tiết cặp (2 tầng, mức an toàn, chú thích từng ngày, phím mũi tên; #230); Kế hoạch giao thanh lưu nổi + cột hôm nay (#228), cột Chủ nhật gạch chéo (#231); đăng nhập chia đôi + chú giải biểu đồ Báo cáo làm mờ chuỗi khác (#229); hai ngoại lệ gradient `--login-hero`, `--weekend-hatch` của AC-ALL-06.1 (chủ dự án duyệt 26/11, test liệt kê đích danh); chỉ client | `DONE` (CI xanh từng PR; phiên con kiểm localhost với CSDL thật, không ghi; production `0010298` bằng Admin User: 5 mục đúng, thanh lưu nổi chưa kiểm vì cần sửa ô) | #228 → #231 | L33 |
| UI19 | Nhóm B giao diện từ mockup (chủ dự án duyệt 26/11): thẻ Ngày chốt ở thanh trên, bấm ra ngày chốt và giờ nạp 6 loại file (`data-freshness` trả `imports[]`, dùng `usp_Import_GetLatest`) và số đếm cạnh mục thanh bên (Vị thế cặp Nguy cấp, Điều chuyển, Đề nghị mua; SP mới `usp_Nav_Counts`, `GET /nav-counts`; AC-LAY-08.x, 09.x; #234); thẻ tóm tắt + chip lọc trạng thái Tồn bị khóa (SP mới `usp_Block_Summary`, `GET /blocks/summary`; AC-LOC-02.9 → .12; #233); bước trạng thái ngang Đề nghị mua ở chi tiết, chấm nối ở danh sách (hàm thuần `requestSteps`, chỉ client; AC-SUP-07.12 → .16; #235); tab kiểu nút gộp cho `ui/Tabs` dùng chung, 7 màn đổi theo (AC-ALL-06.33 thay phần gạch chân của AC-ALL-06.19; #237, sửa khung ôm vừa `w-fit` ở #238) | `DONE` (2 SP chạy 26/11, chủ dự án duyệt; `test:db` 409 và 410 PASS; CI xanh; localhost CSDL thật cho #233, #234; production `40d54e7` bằng Admin User: chip Chốt 21/11, Vị thế 9, thẻ 1 lệnh / 9,000 kg / 6 lệnh, bước Đã gửi → Đã hủy ở danh sách và chi tiết; SENT, MATCHED chỉ kiểm dữ liệu giả vì production chưa có; B10 production `414c632`: 7 màn khung tab 180 → 681 px, không cuộn ngang trang) | #233 → #238 | L34 |
- Rà nợ kỹ thuật cuối ngày đóng băng (chủ dự án hỏi): 8 mục A1 → A8 ghi ở mục 3l `docs/tien-do.md`, chủ dự án quyết để sau nghiệm thu 28/11. Đáng chú ý: lỗ hổng `npm audit` server ở `@azure/msal-node` không chạm luồng đăng nhập SQL của app; 182 lỗi kiểu chỉ trong file test (vitest không kiểm kiểu). Không có phiên con nào đang chạy.
- #251 (chủ dự án yêu cầu): hàng tổng Vị thế chuyển lên **trên** hàng tiêu đề như row 16 Excel; `DataTable` vẽ hàng tổng trước trong `thead`, dính `top: 0`, hàng tiêu đề dính ở mép bằng chiều cao hàng tổng (ResizeObserver). Đo vị trí dính phải đo ô `th` (sticky đặt trên ô), đo `tr` ra số sai. Deploy `122f2fd` (46036346328), production khớp localhost.
- Chủ dự án hỏi vì sao điều phối tự code thay vì giao phiên con: không phải do dọn worktree (quy trình nằm ở AGENTS.md, rules, skill); điều phối tự quyết làm nhanh tại chỗ, chưa đúng với #247 (đủ ba lớp). Từ nay task có code giao phiên con, điều phối review, CI, merge, deploy, ghi tiến độ. Chủ dự án cũng quyết: mốc đóng băng do chủ dự án tự quyết, điều phối không nhắc nữa.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (27/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI20 | Khối thu gọn được ở 3 tab Báo cáo (chủ dự án yêu cầu 27/11): `ui/Card` prop `collapsible` (nút ▾ `aria-expanded`, thân `hidden`, dòng tóm tắt từ số server trả), tự gọn khi toàn màn hình qua `layout/fullscreenContext.ts`; Biến động dự báo (khối Ngày nạp + So sánh), Theo dõi PO (Tóm tắt NCC, biểu đồ), Lịch nhập (biểu đồ + ô PO còn lại); AC-ALL-06.34. Toàn màn hình ở mọi màn có `PageHeader`: tiêu đề một dòng, nút thoát cùng hàng, đệm 24 → 8 px (AC-LAY-06.23, #244); chỉ client | `DONE` (CI xanh, `npm test` 4033 PASS; localhost và production `c66cc81` bằng Admin User: toàn màn hình 191 → 54 px, PO 543 + 468 → 54 + 54 px, Lịch nhập 419 → 54 px, Esc mở lại; #244 production `09f17d6` 1707×772: bảng Biến động dự báo 360 → 455 px, Vị thế 443 → 541 px, Người dùng 400 → 498 px, 1 nút thoát mỗi màn; chưa đo chế độ tối) | #242, #244 | L35 |

## L36. 28/11/2026: Vị thế lọc nhiều mức và có tồn khóa (PR #253), deploy `32c8b7a`

- Chủ dự án đề xuất bấm thẻ "Tồn bị khóa" để lọc và chọn nhiều mức; duyệt phương án có chỉnh (ô Mức cũng chọn nhiều). Lần đầu áp quy tắc mới: task có code giao phiên con (`vi-the-loc-nhieu-muc`, Sonnet, worktree riêng); điều phối review diff, CI, merge, deploy, kiểm production.
- Phiên con: `level` thành danh sách (`level=A,B`, giá trị đơn cũ vẫn chạy, giá trị lạ 400), `blocked=true`; `filtersOf` gom bộ lọc cho ba route; `ui/MultiSelect.tsx` mới; URL giữ `level`, `blocked`. Chủ dự án đăng nhập trong khung Browser của phiên con (không chuyển mật khẩu).
- Lỗi "cột ghim che tiêu đề SOH": đo thật cho thấy chỉ xảy ra khi khung bảng cuộn ngang (cột ghim che phần cuộn qua là đúng chức năng); ở 1707 px bảng tràn 9 px chỉ do dòng phụ "TT · KH" của hàng tổng, nên cho dòng này xuống hai dòng.
- Còn lại (phiên con ghi): bộ lọc nhà máy, Category, Nhóm, Cờ chỉ đọc URL lúc mở trang, không ghi lại; Tab bàn phím tới nút tiêu đề khi đã cuộn ngang có thể nằm dưới cột ghim (hướng sửa `scroll-padding-left`).
- Deploy `32c8b7a` (46088561383). Lần đầu kiểm production không được vì tiện ích Claude in Chrome chưa đăng nhập, còn dòng lệnh bị Cloudflare chuyển hướng 302; chủ dự án đăng nhập tiện ích rồi kiểm đủ (18 / 0 / 1 / 48 / 72 dòng).

- 29/11: chủ dự án yêu cầu tab Gợi ý của Đề nghị mua có "Dùng số này" như FE (ảnh FE: Thiếu nguồn 28 ngày 60,000). Giao phiên con `de-nghi-mua-thieu-nguon`. Phiên con phát hiện số FE (TASK-045/048 C, giao đủ k × U) khác số bản 3 (Q-025 a, giao tối đa PO rồi dừng), hỏi Q-132; điều phối đề xuất B, chủ dự án chọn B: cách tính FE chỉ cho cột này. Hệ quả có chủ đích: app có hai số "thiếu nguồn" (HG 2300138 ngày chốt 25/11: cột Gợi ý 60.000, chi tiết Vị thế 36.194), chú thích trên bảng nói rõ. Lệch FE một ca: cặp không có NCC nào thì bản 3 cộng đủ 28 ngày (FE dừng ở lần thiếu đầu; làm như FE cần SP trả NCC mặc định BR-27d).
- Deploy `eeaff5c` (46221209112); kiểm production lần đầu không được vì tiện ích Claude in Chrome mất kết nối, chủ dự án kết nối lại rồi kiểm đủ. Còn lại: bảng Gợi ý cuộn ngang ~97 px ở 1280 px khi đã chọn dòng (muốn vừa khít phải ẩn mặc định một cột, chờ chủ dự án quyết).

- 29/11: chủ dự án yêu cầu Báo cáo → Biến động dự báo có số liệu subtotal trên header như Vị thế; giao phiên con `bien-dong-hang-tong` (chỉ client, dùng lại hàng tổng của `DataTable`, số `data.total` sẵn có). Merge #257, deploy `a79d52f` (46227430851), production khớp số dòng tổng cũ.

- 29/11: chủ dự án muốn Chụp lịch có các điểm hay của FE; điều phối so FE với bản 3 và hỏi 4 mục (gom lịch, ảnh/icon, Đã gửi, lưu server), chủ dự án chọn cả 4 (chấp nhận sửa AC-DEL-02.6 vốn cấm Đã gửi, `localStorage`, lưu ảnh ở server). Một phiên con `chup-lich-nhu-fe`, hai PR nối tiếp: #259 (client) rồi #260 (server). Review: nới `clientTokenStorage.test.ts` chỉ đúng `delivery-plans/snapshotStore.ts` + 2 khóa, mẫu cấm token vẫn áp mọi file; ảnh minh chứng dùng dữ liệu giả; lưu file chặn traversal 2 lớp, kiểm chữ ký PNG, cờ `wx`, lỗi không lộ đường dẫn gốc.
- Rủi ro đã báo chủ dự án: quyền lưu ảnh là `delivery-plan.view` (như FE, đúng Q-078) nên tài khoản chỉ xem cũng ghi được file, về lý thuyết làm đầy đĩa; muốn chặt hơn đổi sang `delivery-plan.edit` (sửa Q-078). Deploy `5e64019` (46232198974); bật lưu server cần đặt `SNAPSHOT_EXPORT_DIR` trên LXC 101.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (28/11/2026, giữ nguyên văn):

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| UI21 | Vị thế theo mẫu hàng tổng của bảng Excel theo dõi vị thế (chủ dự án duyệt 27/11): hàng tổng dính dưới tiêu đề, server tính trên mọi dòng khớp lọc/tìm (`GET /position/summary`, hàm thuần `summarizePositions`: Σ kg, Ngưỡng % gộp Σ MTD ÷ Σ nhu cầu, DOI và ngày bảo vệ gộp, mốc sớm nhất); ô Nhịp chuẩn và tô đỏ ▲ Ngưỡng % vượt nhịp quá 10 điểm (BR-37, chép `usageVsForecast` từ FE); mặc định sắp nhà máy rồi mã NL; AC-POS-01.69 → .71; không đổi SQL. Hàng tổng chuyển lên **trên** hàng tiêu đề như Excel, cả hai dính khi cuộn (#251) | `DONE` (`npm test` 4900 PASS, CI xanh; production `840da51` bằng Admin User: Σ 72 dòng, SOH 792.831, Ngưỡng gộp 80,9%, DOI gộp 22,1 → 17/12/2026, nhịp 83,3%, Ngưỡng 98,4% / 120% tô đỏ, 61,3% thường; tìm "Vitamin" → Σ 19 dòng khớp bảng; #251 production `122f2fd`: cuộn 300 px, hàng tổng dính mép trên, tiêu đề khít dưới ở 49 px; chưa đo chế độ tối) | #247, #251 | L35 |
| UI22 | Vị thế lọc nhiều mức (chủ dự án duyệt 28/11, có chỉnh: ô Mức cũng chọn nhiều): thẻ mức thêm/bỏ, ô Mức thành ô chọn nhiều có checkbox (`ui/MultiSelect.tsx`, không thêm thư viện), `level=A,B` trên API và URL; thẻ "Tồn bị khóa" bấm để lọc `blocked=true` (blockedKg > 0, khác cờ Khóa vượt SOH); `filtersOf` dùng chung cho danh sách, hàng tổng, Excel; hàng tổng hết làm tràn ngang ở 1707 px; sửa Swagger `sort`; AC-POS-01.72 → .74; không đổi SQL. Phiên con `vi-the-loc-nhieu-muc` (lần đầu giao phiên con sau quy tắc mới) | `DONE` (`npm test` 4924 PASS, CI xanh; production `32c8b7a` bằng Admin User: Nguy cấp + Cảnh báo 18 dòng, + tồn khóa 0, chỉ tồn khóa 1 dòng BD 2300138 khóa 50.000 kg khớp thẻ, Cân đối + Tồn dư 48, bỏ chọn 72; chưa đo chế độ tối, bản EN) | #253 | L36 |
| UI23 | Đề nghị mua → Gợi ý: cột "Thiếu nguồn 28 ngày" và nút "Dùng số này" như FE (TASK-048 C; chủ dự án yêu cầu 29/11). Q-132 chủ dự án chọn B: cách tính FE (tổng phần PO không đáp ứng của mọi lần giao k × U trong C+1 … C+28, số chẵn chuyến khi PO hết) **chỉ cho cột này**; BR-36 chung, lưới Đề xuất Kế hoạch giao, dự phóng, Danh sách cần mua giữ Q-025 (a). Hàm `position/domain/sourceShortage28.ts` dùng chung vòng duyệt `suggestDeliveries` (`onUnmet`); AC-SUP-07.17 → .20; không đổi SQL. Phiên con `de-nghi-mua-thieu-nguon` | `DONE` (`npm test` 4939 PASS, CI xanh; production `eeaff5c` bằng Admin User: BD 3300935 4.300, HG 2300138 60.000, HG 3400172 825 khớp FE; "Dùng số này" chọn dòng, điền 60000, không gửi request; còn cuộn ngang ~97 px ở 1280 px khi chọn dòng) | #255 | L36 |

## L37. 29–30/11/2026: PR #262 → #272 (ERP, Chụp lịch gọn, Kế hoạch giao, Tài khoản, Phân quyền, Chuyển hàng, Vị thế, Đề nghị mua), kế hoạch giao diện UI-1 → UI-8

- Quy tắc điều phối mới (chủ dự án 27/11): task có code giao phiên con; điều phối review, merge khi CI xanh, deploy khi được cho phép trong lượt. Mỗi PR #262 → #272 do một phiên con làm, điều phối đọc diff và ảnh minh chứng trước khi merge, kiểm production bằng phiên Admin có sẵn (không gõ mật khẩu).
- Q-133 (chủ dự án chọn A 30/11): giữ BR-71, nhà máy nhận phải đang theo dõi NL; #268 thêm nhãn "chưa có tồn", #269 câu chỉ đường bật theo dõi cặp và link Danh mục theo quyền.
- Vị thế: chủ dự án hỏi "số ngày hết tồn sau khi cộng PO pending" → đã có "Ngày được bảo vệ" (BR-16a); #270 thêm ngày "Hết hàng (tính cả PO)" do server tính (`daysToDate` dùng chung với ngày hết hàng của DOI), số 0 mờ (phương án A), SOH 0 đỏ; #271 đổi Giao 7 ngày từ chữ xanh lá sang chip `info` (chủ dự án chọn A).
- Mock ERP: PR261126-003 bị ERP từ chối 400 VALIDATION vì 598 kg không chẵn bao 25 kg (mock kiểm quy cách); chủ dự án giữ nguyên mock. Giao diện mock để mở quyền ghi (`ERP_UI_READONLY=0`) để demo nút "Tạo PO"; trước demo Reset demo + nạp lại V3.
- Sự cố 30/11 sáng: Cloudflare Tunnel 1033 (máy chủ ở nhà mất kết nối), runner LXC 101 offline; job deploy xếp hàng tự chạy khi chủ dự án bật lại.
- Giao diện: chủ dự án hỏi Animate UI; điều phối khuyên không (cần motion + Radix + shadcn chưa duyệt; hiệu ứng không chữa "AI slop"). Chủ dự án chọn A (CSS sẵn có + rà soát), phiên con `ui-draft-artifact` dựng bản nháp, kế hoạch 8 task và 5 quyết định ở dòng UI27. Hạn mức tuần 30/11 đã dùng 92%, nên chờ đặt lại.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (01/12/2026, giữ nguyên văn):

| UI24 | Báo cáo → Biến động dự báo: dòng "Tổng đang lọc" (trong thân bảng) thành hàng tổng dính TRÊN tiêu đề như Vị thế (`DataTable` `summaryLabel` + `Column.summary`), số vẫn là `data.total` server tính trên mọi dòng khớp lọc/tìm; AC-RPT-04.8; chỉ client. Phiên con `bien-dong-hang-tong` | `DONE` (`npm test` 4942 PASS, CI xanh; production `a79d52f` bằng Admin User: Σ 66 dòng, 900,143 → 840,970, ▼ -8.8%, -81,033; cuộn 300 px hàng tổng dính mép trên, tiêu đề khít dưới ở 47 px) | #257 | L36 |
| UI25 | Chụp lịch (Kế hoạch giao) như FE (chủ dự án chọn cả 4 mục 29/11, sửa AC-DEL-02.6): #259 lọc NM · NCC · loại hàng, "Xuất theo" 5 kiểu → ZIP, ảnh và icon như FE (bỏ vạch trạng thái chuyến vì AC-DEL-02.3), "Đã gửi" + nhật ký tuần ở `localStorage` (2 khóa, test chống lưu token nới đúng 1 file); #260 `POST /delivery-plans/snapshots` lưu PNG vào `<SNAPSHOT_EXPORT_DIR>/<dd-mm-yyyy>/` (quyền `delivery-plan.view` theo Q-078, chặn path traversal 2 lớp, PNG ≤ 8 MB, không ghi đè, mặc định TẮT). Phiên con `chup-lich-nhu-fe` | `DONE` (`npm test` 4976 PASS, CI xanh; production `5e64019`: hộp thoại đủ lọc, Xuất theo 5 kiểu, nút có icon; chưa bấm Chụp trên production; **lưu server chờ chủ dự án đặt `SNAPSHOT_EXPORT_DIR` + thư mục ghi được trên LXC 101**) | #259, #260 | L36 |

## L38. 30/11 → 01/12/2026: PR #274 → #281, giao diện UI-1 → UI-8

- Làm đúng kế hoạch UI27: 8 task lần lượt, mỗi task một phiên con (UI-1, UI-2, UI-8 Opus; còn lại Sonnet), điều phối đọc diff + ảnh rồi merge khi CI xanh; chủ dự án nói "Deploy, giao UI-n" để deploy bản vừa merge và giao task kế tiếp cùng lượt.
- UI-5: AC-POS-01.33 (≤ 1750 px ở 375 px) chưa đạt trên dữ liệu giả (2226 → 2013 px), lỗi có từ trước UI-5 nên vẫn merge như một cải thiện.
- UI-7: test cũ `brandTokens`, `loginHeroLegend` sửa theo D5 (bỏ gradient, ô thống kê đã duyệt), không làm yếu test; ẩn khóa nhạy cảm ở giao diện là lớp thứ hai sau `auditView.maskSecrets`.
- UI-8: CI đỏ lần đầu vì test ở `server/tests/unit` import file `.tsx` có `react` (CI server không cài thư viện client); sửa bằng hàm thuần `dailyFileLogic.ts`. Điều phối đồng ý câu chữ AC-SUP-04.43 (tab theo nguồn thay cho khối xếp chồng, theo kế hoạch đã duyệt). Bảng 5 file gọi `GET /imports` 5 lần, chưa gộp vì không đổi server.
- Gợi ý brief sau: test giao diện chỉ import file `.ts` thuần, phần giao diện đọc mã nguồn dạng văn bản.
- Việc mở (chưa duyệt): thêm `stockoutDate` cho `urgentPairs` Bảng điều khiển; đo AC-POS-01.33 trên dữ liệu thật; đánh dấu `isSystem` cho FACTORY/PLANNER/VIEWER (cần lệnh ghi SQL).

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (01/12/2026, giữ nguyên văn):

| UI26 | 29–30/11/2026, mỗi việc một phiên con, đều deploy production: #262 gửi đề nghị mua sang ERP + X-Request-Id; #263, #264 Chụp lịch gọn (ảnh một NCC bỏ khối NCC, số chuyến; ngày trống không chữ, không "0 t"); #265 Kế hoạch giao Tuần/Bảng (ngày đã qua tô nhạt màu báo động, bỏ chip Trễ, thẻ gọn, NCC ngắn, "PO bổ sung sau"); #266 lưới Tài khoản, #267 Phân quyền + ma trận (chip vai trò dùng chung `ui/RoleChip.tsx`, nút biểu tượng `ghostDanger`); #268, #269 Chuyển hàng: nhãn "chưa có tồn", câu chỉ đường bật theo dõi cặp (Q-133 A, giữ BR-71); #270, #271 Vị thế: "Hết hàng (tính cả PO)" (BR-16a), số 0 mờ, SOH 0 đỏ, Giao 7 ngày chip xanh dương; #272 Đề nghị mua tab ① Cần mua ② Gợi ý ③ Đề nghị | `DONE` (CI xanh từng PR; production `fbb16ec` kiểm bằng phiên Admin có sẵn) | #262 → #272 | L37 |
| UI27 | Giao diện bớt "AI slop" (chủ dự án duyệt 30/11/2026 theo đề xuất): không thêm thư viện (không Animate UI/motion/Radix), chỉ CSS sẵn có; bản nháp artifact `3ZeYtQNWucoXbQgdxTfgaB`. 8 task, mỗi task một PR, theo thứ tự: **UI-1** nền chung (token chuyển động, `row-flash`, `skel-pulse`, Tabs thanh trượt, `SectionTitle` bỏ chấm + in hoa, `PageHeader` bỏ vạch trái, `Card` gọn, bỏ `--page-glow`; Opus) → UI-2 Bảng điều khiển (dải tỷ lệ mức, bảng cặp cần xử lý; Opus) → UI-3 Kế hoạch giao (một nút "Lưu (n)", menu Xuất, Tabs chung; Sonnet) → UI-4 Đề nghị mua + Điều chuyển (chip trạng thái bấm được, vạch 3 bước TO; Sonnet) → UI-5 Vị thế (Lọc thêm (n), skeleton, chi tiết cặp gập mở; Sonnet) → UI-6 Báo cáo (tô 3 NCC lớn nhất; Sonnet) → UI-7 Nhật ký "trước → sau" + Đăng nhập nền phẳng (Sonnet) → UI-8 Nạp dữ liệu (kiểm màn thật trước; Opus). Quyết định đổi AC: D1 AC-ALL-07.14 tiêu đề mục mới, D2 AC-ALL-06.27 bỏ quầng sáng, D3 AC-DEL-03.17 **giữ đỏ nhạt** ngày đã qua, D4 AC-RPT-00.8/.9 chỉ tô 3 NCC, D5 AC-ALL-01.7 đăng nhập nền phẳng | `TODO` (1–2 phiên con cùng lúc; deploy sau UI-1, rồi gộp 2–3 PR) | | L37 |

## L39. 01/12/2026: PR #283 → #285, UI-9, UI-10, sửa hộp thoại bị thanh trên che

- Chủ dự án xem UI-8 trên production, nêu 6 điểm (căn hàng, chân trang, gập nhóm thanh bên, thẻ Ngày nạp hiển thị, vạch màu trái, gợi ý chiếm chỗ); điều phối đo trên production (nút chân thanh bên 36 px, phân trang 34 px) rồi đề xuất UI-9, UI-10. Vạch màu hàng Vị thế là AC-POS-01.40 nên hỏi lại; chủ dự án "Duyệt, bỏ cả 2 vạch".
- UI-10: trạng thái mở gợi ý và nhóm thanh bên lưu `localStorage` họ khóa `premixtrack_help`, đọc ghi bọc try/catch; test `clientTokenStorage` mở rộng cho họ khóa này. Thẻ Ngày nạp hiển thị cao 263 → 140 px ở 1280 px.
- #285: hộp "Xem nội dung" bị thanh trên che. Nguyên nhân: `.page-enter` dùng `animation … both`, hiệu ứng opacity còn hiệu lực sau khi chạy nên khung trang thành stacking context, z-60 của hộp thoại bị nhốt dưới thanh trên z-40. Đổi sang `backwards`; test `uiLayering` cấm fill `both`/`forwards` và thuộc tính tạo stacking context trên `.page-enter`.
- Việc mở (chưa duyệt): thẻ đếm Vị thế chật ở 1280 px; `stockoutDate` cho `urgentPairs`; đo AC-POS-01.33 trên dữ liệu thật; `isSystem` cho FACTORY/PLANNER/VIEWER (cần lệnh ghi SQL).

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (01/12/2026, giữ nguyên văn):

| UI28 | Giao diện bớt "AI slop" (kế hoạch UI27, chủ dự án duyệt 30/11/2026, không thêm thư viện), mỗi task một phiên con: #274 UI-1 nền chung (token chuyển động, Tabs thanh trượt, `.skeleton`, `.collapse-grid`, bỏ quầng sáng); #275 UI-2 Bảng điều khiển; #276 UI-3 Kế hoạch giao; #277 UI-4 Đề nghị mua + Điều chuyển; #278 UI-5 Vị thế; #279 UI-6 Báo cáo (tô 3 NCC lớn nhất, D4); #280 UI-7 Nhật ký "trước → sau" (AC-ADM-03.5 → .8) + Đăng nhập nền phẳng (D5); #281 UI-8 Nạp dữ liệu (bảng 5 file, tab nguồn, AC-SUP-04.41 → .45) | `DONE` (CI xanh từng PR; production `0412cf3` 01/12; ảnh `docs/playwright-mcp/ui*-*.png` chụp trên API giả, chưa kiểm UI-6 → UI-8 trên dữ liệu thật; AC-POS-01.33 375 px chưa đo trên dữ liệu thật) | #274 → #281 | L38 |

## L40. 01–02/12/2026: PR #287 → #295, tăng tốc tải, lịch giao tại chỗ, Kế hoạch giao gọn

- Tăng tốc: điều phối đo production bằng Resource Timing (sàn mạng ~120–150 ms mỗi API qua Cloudflare Tunnel; màn Vị thế gọi 3 API cùng chạy `usp_Position_LoadSnapshot`). Chủ dự án hỏi "tạo TO, đề xuất lên lịch xong có load lại không" → cam kết xóa cache sau mọi request ghi; chọn A + B (hai phiên con song song, server và client). #289 dùng "thế hệ" để lần đọc bắt đầu trước khi ghi không được lưu vào cache, khóa cache theo phạm vi nhà máy (G5), đóng băng kết quả. CI của #290 chạy trước khi #289 vào `dev` nên điều phối chạy lại build + 5320 test trên bản gộp. Đo lại production qua `Server-Timing`: lượt hit SQL 9–37 ms.
- #288: hai TO demo của ERP giả lập (dải `HQ/TO/99xxxxxx`) luôn đứng đầu khi sắp giảm dần theo số; điều phối chọn giữ đúng lời chủ dự án, chỉ ghi chú.
- #293: chủ dự án hỏi thêm nút "Tạo PO" trong chi tiết cặp; điều phối khuyên không (PO do bộ phận mua hàng tạo trên D365, đặc tả mục 3), thay bằng "Tạo đề nghị mua". PUT `/delivery-plans` thay theo tuần × cặp với khóa lạc quan 409, nên hộp lịch giao tại chỗ không cần API mới. BR-27d server chỉ có mức đầu → Q-134 chờ chủ dự án.
- #285 (L39) và các PR giao diện: phiên con chụp ảnh lưu vào thư mục chính; trước khi pull điều phối so với `dev` (giống hệt) rồi chuyển ra scratchpad.
- Việc mở (chưa duyệt): C bỏ bước chờ nối tiếp khi F5; D tách kiểm ERP (1,75 s) khỏi màn Nạp dữ liệu; lọc "quá ngày chưa giao"; đưa bộ lọc Kế hoạch giao vào URL.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (02/12/2026, giữ nguyên văn):

| UI29 | Sau UI-1 → UI-8 (L39), chủ dự án xem production 01/12/2026, mỗi PR một phiên con: #283 UI-9 căn hàng (nút chân thanh bên và phân trang cùng cao), nhóm thanh bên gập/mở theo module, `ui/FilterCard`, **bỏ vạch màu trái** ở khối ghi chú và ở hàng Vị thế (chủ dự án duyệt "bỏ cả 2 vạch"; sửa AC-POS-01.40, .64; AC-ALL-07.18 → .21); #284 UI-10 gợi ý ẩn mặc định, nút "Cách tính/Giải thích/Cách dùng" (`ui/help/HelpToggle`, 14 chỗ, nhớ theo trình duyệt), thẻ "Ngày nạp hiển thị" một hàng cuộn ngang (AC-ALL-07.22, .23, AC-RPT-04.9); #285 hộp thoại, ngăn kéo bị thanh trên che: `.page-enter` fill `both` → `backwards` (lỗi có từ khung trang ban đầu; AC-LAY-05.4) | `DONE` (CI xanh từng PR; production `c8e8023` 01/12; ảnh chụp trên API giả, chưa kiểm lại trên dữ liệu thật) | #283 → #285 | L39 |

## L41. 02–04/12/2026: PR #297 → #308, thanh Kế hoạch giao một hàng, Chụp lịch, thanh bên mẫu B

- 02/12: chủ dự án bỏ C (bỏ bước chờ nối tiếp khi F5) và D (tách kiểm ERP khỏi Nạp dữ liệu) trong việc mở của L40. Q-134 chốt **giữ mức đầu BR-27d** (NCC dòng PO Pending gần nhất), không sửa SP.
- 02/12: bật lưu ảnh Chụp lịch lên máy chủ: `SNAPSHOT_EXPORT_DIR=/app/storage_data/snapshots` (thư mục host `/opt/DataImport_premixtrack_v3/snapshots`, nằm trong mount sẵn có, không sửa compose); chi tiết nhật ký triển khai mục 23.
- #305: ảnh xem trước Chụp lịch trống trên production vì CSP helmet `img-src 'self' data:` chặn `blob:`. Lỗi có từ trước #302; Vite dev không có CSP nên phiên con không thấy. Sửa bằng `canvas.toDataURL`, không nới CSP. Bài học: lỗi phụ thuộc CSP phải kiểm trên bản build hoặc production.
- #304: mẫu đầu của điều phối ước "≥ 1536 px một hàng" quên bề ngang thanh bên; đổi sang bậc thu gọn đo bằng ResizeObserver (`scrollWidth` > `clientWidth`). Đo production: 1920 bậc 0 (ô tìm 564 px), 1536 bậc 1, 1280 bậc 2 (231 px), 1024 bậc 3 cuộn ngang.
- #307, #308: thanh bên giữ đúng 256 / 80 / 288 px qua mọi lần bấm nhờ `scrollbar-gutter: stable`; hàng đổi ngày Lịch NCC giao dùng container query, nhãn ngày rộng cố định để mũi tên không nhảy; một hàng từ 1920 xuống 320 px.
- Kiểm #305 trên production làm Solathal Nu bị đánh dấu đã gửi trong `localStorage`; điều phối bỏ tick để trả lại, có thể còn một dòng nhật ký tuần.
- Việc mở (chưa duyệt): thu hẹp khoảng trống quanh "Thứ 6" ở hàng đổi ngày nếu chủ dự án muốn.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (04/12/2026, giữ nguyên văn):

| UI30 | 01–02/12/2026, chủ dự án yêu cầu từng việc, mỗi PR một phiên con, đều deploy: #287 thẻ đếm Vị thế một dòng ở 1280 px (container query, AC-POS-01.82); #288 Đề nghị mua, Đề nghị điều chuyển, Danh sách TO mặc định giảm dần theo số (AC-SUP-07.37, AC-SUP-13.12, AC-LOC-04.8); **tăng tốc tải** #289 `Server-Timing` + cache kết quả vị thế 60 s xóa sau mọi request ghi (AC-POS-01.83 → .87) và #290 client giữ danh mục, `nav-counts`/`data-freshness` dùng chung (US-ALL-09; production đo lại: Vị thế 0,6–0,7 → 0,15 s, Bảng điều khiển 0,88 → 0,25 s); #291 hàng tổng Σ gập/mở (AC-ALL-07.24); #292 gập mọi nhóm thanh bên, nút chủ đề/VI-EN cùng cỡ, thẻ Ngày nạp gập sẵn; #293 thêm lịch giao và tạo đề nghị mua ngay trong chi tiết cặp, NCC mặc định mức đầu BR-27d (AC-POS-01.88 → .92, AC-DEL-03.23, AC-SUP-07.38; Q-134); #294 Kế hoạch giao dải trạng thái một dòng thay 3 khối (306 → 49 px); #295 lọc Trạng thái giao + sửa ghi chú tại chỗ (AC-DEL-03.28, .29) | `DONE` (CI xanh từng PR; production `2b4de57` 02/12; ảnh chụp trên API giả, chưa kiểm luồng ghi trên dữ liệu thật) | #287 → #295 | L40 |

## L42. 04–09/12/2026: PR #310 → #315, BR-09a, tài liệu bàn giao, dọn trước khi public

- #310: Q-135 chốt phương án A, gom DOI 12 chữ số có nghĩa trước khi so ngưỡng (BR-09a; `doiExact` giữ số thô). Deploy 04/12 run 47362342370. Báo cáo đề án cần sửa chương 3 mục 3.1.4 ý 3, 5 và slide 5: "mức cảnh báo so trên DOI đã gom 12 chữ số có nghĩa (BR-09a)".
- #311, #312: theo bộ tài liệu mẫu của chủ dự án, thêm README dựng 7 bước, tổng quan, cấu trúc mã nguồn (99 route, 16 module), thiết kế CSDL (28 bảng, 97 SP + 17 TVP) sinh bằng `database/scripts/gen-data-dictionary.mjs` (có `--check`, chuẩn hóa CRLF); dữ liệu mẫu tự tạo ngày chốt 30/10/2026. `NOT_RUN`: dựng thử trên máy sạch theo README. Ý tưởng: đưa `gen-data-dictionary --check` vào CI.
- Public repo: deploy không đổi (`deploy.yml` chỉ chạy tay). Rủi ro chính là runner tự host nhận việc theo nhãn, PR từ fork có thể thêm workflow chạy trên LXC 101 (đọc được `.env`). Quét lịch sử 896 commit + 312 nhánh PR: không có mật khẩu, khóa, token, `.env`, dữ liệu thật; tên file Unicode cần `-c core.quotepath=false` mới quét đúng.
- #313: IP LAN thật → `192.0.2.x` (RFC 5737), sửa regex `healthSqlContract` theo IP mới để test không mất tác dụng; bỏ PDF "6 bước" khỏi repo. Bài học: `git pull` commit xóa file làm mất luôn bản ở máy dù đã `git rm --cached` (khôi phục từ lịch sử, hash khớp). #314: bỏ "Hướng dẫn Dự Án Web-APP" (chủ dự án lưu nơi khác). #315: bỏ đường dẫn thư mục cá nhân trong `AGENTS.md`.
- Giữ `AGENTS.md`, `CLAUDE.md`, `.agent/`, `.skill/`, `.claude/skills/` trong repo: phiên con chạy worktree cắt từ `origin/dev` cần các file này. IP, PDF, tài liệu vẫn còn trong lịch sử git (không viết lại lịch sử).

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (09/12/2026, giữ nguyên văn):

| UI31 | 02–04/12/2026, chủ dự án yêu cầu từng việc, mỗi PR một phiên con, đều deploy: #297 màu mức tối đa 3 màu (1A) + Bảng điều khiển về bố cục trước UI-2 (2A); #298 bỏ khoảng trống thừa Bảng điều khiển (`sr-only` trong khung cuộn); #299 thẻ mức Dashboard dùng chung `LevelStrip`, bỏ icon mức, hover vòng cơ cấu; #300 ô ngày dd/mm/yyyy, nút Xuất ảnh, chân thanh bên; #301, #303 thẻ chuyến thụt 6 px, bỏ vạch dọc (tab Tuần và ảnh Chụp lịch, AC-DEL-03.30, AC-DEL-02.14); #302 dấu ✓ NCC đã gửi, hộp Chụp lịch hai cột (AC-DEL-02.15 → .20); #304 thanh Kế hoạch giao một hàng, thu gọn theo bậc đo bằng ResizeObserver (AC-DEL-03.19, .31 → .34); #305 ảnh Chụp lịch hiện dưới CSP (data URL thay `blob:`), lịch sử gửi thu gọn sẵn; #306 Tồn bị khóa mặc định Đang khóa (AC-LOC-02.13); #307 thanh bên mẫu B (⇕ thu gọn/mở tất cả nhóm, chân hai công tắc, rộng cố định 256/80/288 px, AC-ALL-07.25 → .28); #308 bỏ dòng MENU, ⇕ xuống chân thanh, hàng đổi ngày Lịch NCC giao không tràn (AC-VIE-01.19) | `DONE` (CI xanh từng PR; production `083b955` 04/12 run 47260289907, kiểm chỉ đọc ở 1707 px; `NOT_RUN`: tối/EN của thanh Kế hoạch giao và thanh bên trên production, cuộn ngang bậc 3 ở 1024 px trên dữ liệu thật) | #297 → #308 | L41 |

## L43. 14/12/2026: PR #316 → #319, public repo, TO chờ xuất, xem trước khi chuyển hàng

- Repo đã public, đã bật duyệt workflow cho PR từ fork. Còn chờ chủ dự án: quyền dùng logo LHU.
- Câu hỏi gốc của chủ dự án: TO mới tạo hiện ở đâu để giải trình. Không trừ vào SOH hay DOI (tồn chỉ lấy từ file ERP), không cộng vào Đi đường của kho nhận khi chưa xuất; chỉ thêm thông tin tham khảo. Duyệt 14/12: Đ1 → Đ5 theo đề xuất (kế hoạch mục quyết định).
- #317 tài liệu BR-81 → BR-83, 21 AC. #318 phần A: dòng phụ `−chờ xuất · +chờ về` ở ô Đi đường, "sau xuất" cạnh DOI, mục TO chờ ở chi tiết cặp, nhãn ngày TO ở dự phóng; tách hàm `stockDays` khỏi `calculatePosition` (G3). #319 phần B: `GET /transfer-requests/manual-preview` (chỉ đọc), khối so sánh hai kho ở bước xem lại.
- Kiểm: 5501 ca (#318), 5525 ca (#319) PASS; chiều cao dòng Vị thế chênh 0 px ở 375 → 1536 px. Cột Đi đường 91 → 120 px với số mẫu lớn; DOI từ 1.000 ngày mà có chờ xuất thì cột rộng thêm khoảng 20 px (ước tính).
- `NOT_RUN`: `test:db` (không đổi SP); chưa xem trên dữ liệu thật. Sau deploy kiểm: mã nhà máy bên kia ở chi tiết cặp (lấy qua `usp_Factory_List`), số "Hiện tại" của xem trước khớp bảng Vị thế.
- Giới hạn đã biết, cố ý không đổi: gợi ý mua của kho cho chưa tính phần chờ xuất cho tới khi TO xuất.
- Deploy 14/12 (#320, `dc8de38`): lần chạy 1 của run 49326409892 lỗi ở bước dựng container vì `npm ci` hết giờ khi tải gói `xlsx` từ CDN của SheetJS, container cũ vẫn chạy; chạy lại lần 2 thì đạt, health UP, CSDL UP. Kiểm trên production (chỉ đọc, VI sáng 1707 px): dòng phụ chờ xuất, "sau xuất", mục TO chờ ở chi tiết cặp, xem trước khi chuyển hàng khớp số bảng Vị thế; không tạo đề nghị.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (14/12/2026, giữ nguyên văn):

| D32 | 04–09/12/2026: #310 BR-09a mức cảnh báo so trên DOI gom 12 chữ số có nghĩa (Q-135 `RESOLVED`, AC-POS-01.93, AC-SUP-07.39; deploy 04/12 run 47362342370, production `98bcec0`); #311 bộ tài liệu bàn giao (README dựng 7 bước, `TONG-QUAN`, `CAU-TRUC-MA-NGUON`, `THIET-KE-CSDL`, `gen-data-dictionary --check`); #312 dữ liệu mẫu tự tạo `database/sample/`; #313 → #315 dọn trước khi public repo (IP LAN → `192.0.2.x`, bỏ 2 tài liệu giảng viên khỏi repo + `.gitignore`, bỏ đường dẫn thư mục cá nhân). #311 → #315 chỉ tài liệu, không cần deploy | `DONE` (CI xanh; quét lịch sử 896 commit + 312 nhánh PR: không có bí mật) | #310 → #315 | L42 |

## L44. 16/12/2026: PR #322, #323, đi hai chiều từ chi tiết cặp

- Chủ dự án hỏi có thể bấm một mốc ở dự phóng để tới lịch giao rồi quay về chi tiết cặp không, áp dụng cho cả TO. Duyệt 16/12: cả Lịch giao và TO.
- #322 tài liệu: AC-POS-01.107 → .116, kế hoạch `TASK-lien-ket-hai-chieu-plan.md`; tiến độ ghi production `dc8de38`.
- #323 (chỉ giao diện): ngày có lịch giao trên biểu đồ hoặc bảng dự phóng mở Kế hoạch giao đúng cặp và tuần (không mở hộp Thêm dòng); số TO mở trang chi tiết TO; "Xem tất cả TO" mở Danh sách TO đã lọc. Kế hoạch giao, Danh sách TO, chi tiết TO có nút "← Quay lại Vị thế" về đúng mục (`jump=`, gỡ khỏi URL sau khi cuộn).
- Lúc xem PR phát hiện AC-POS-01.109 ban đầu bỏ sót trang chi tiết TO đang có; chủ dự án chọn giữ trang chi tiết, đã sửa trên cùng PR. Sửa lời AC .109, .111, .112, .115; Q-136 `RESOLVED`.
- Kiểm: `npm test` 5540 ca PASS, CI xanh; trình duyệt với API giả ở 375 và 1536 px. Liên kết "Lịch giao" đặt ở ô Ngày vì ở ô sự kiện làm dòng cao 49 → 69 px ở 375 px.
- `NOT_RUN`: `test:db` (không đổi SP); cảm ứng trên máy thật (một chạm vào ngày có lịch giao chuyển trang ngay); EN, giao diện tối, điện thoại; bấm điểm trên biểu đồ ở production.
- Deploy 16/12 `998e756` (#324): run 49832096402 lỗi ở bước lấy mã vì truyền commit rút gọn (checkout chỉ nhận mã đầy đủ 40 ký tự; chưa build, bản cũ vẫn chạy); run 49832362106 với mã đầy đủ thì đạt, health UP, RAM 156,6 MiB. Kiểm trên production (chỉ xem, VI sáng, ngày chốt 28/11): số TO chờ của BD · 2300401 → trang chi tiết TO, có cả "← Danh sách TO" và nút quay lại, về đúng mục TO chờ; ngày 05/12 ở bảng dự phóng của VL2 · 2300401 → Kế hoạch giao tuần 30/11, lọc đúng cặp, không mở hộp Thêm dòng, về đúng mục Dự phóng; `jump` được gỡ khỏi URL.

## L45. 16/12/2026: PR #326, #327, dấu ngày có lịch giao trên dự phóng

- Sau deploy `998e756`, chủ dự án thấy phải rê chuột từng ngày trên biểu đồ mới biết ngày nào có lịch giao để bấm. Duyệt 16/12 phương án "Dấu và dòng ngày".
- #326 tài liệu: AC-POS-01.117 → .119, mục 4 của `TASK-lien-ket-hai-chieu-plan.md`.
- #327 (chỉ giao diện): dấu ▲ trên đường "Đã lên lịch" ở ngày `plannedKg ≠ 0`, tô theo màu mức khi ngày đó có rủi ro, lớp `ReferenceDot` nằm trên chấm đang rê; chú thích "▲ có lịch giao, bấm để mở"; dòng "Lịch giao: 02/12 · 05/12" cạnh nút "Cách tính", quá 5 ngày có "+N". Thiếu `delivery-plan.view` thì không có cả ba.
- Kiểm: `npm test` 5544 ca PASS, CI xanh; trình duyệt với API giả ở 375 / 768 / 1280 / 1536 px. Ở 375 px dòng ngày xuống hàng (hàng nút 40 → 88 px), từ 768 px cùng hàng.
- Deploy 16/12 `f6e720c` run 49838984024: health UP, RAM 154,1 MiB. Kiểm trên production (chỉ xem, VL2 · 2300401, VI sáng): 2 dấu ▲ (02/12 cam vì dưới mức an toàn, 05/12 xanh), chú thích, dòng ngày cùng hàng nút; bấm ▲ 05/12 mở Kế hoạch giao tuần 30/11 đúng cặp.
- `NOT_RUN`: `test:db` (không đổi SP); EN, giao diện tối từ 768 px, 375 px trên dữ liệu thật, cảm ứng trên máy thật.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (16/12/2026, giữ nguyên văn):

| TOCX | TO chờ xuất ở Vị thế (phần A #318: BR-81, BR-82, AC-POS-01.94 → .106), xem trước hai kho khi chuyển hàng (phần B #319: BR-83, AC-SUP-15.30 → .37); kế hoạch `docs/plans/TASK-to-cho-xuat-plan.md` | `DONE` (deploy `dc8de38` 14/12, đã kiểm trên production 14/12; còn EN, tối, điện thoại) | #317 → #320 | L43 |
| LK2C | Đi hai chiều từ chi tiết cặp: ngày có lịch giao ở dự phóng → Kế hoạch giao đúng tuần; số TO → Danh sách TO; nút "← Quay lại Vị thế" về đúng mục (AC-POS-01.107 → .116, chỉ giao diện); kế hoạch `docs/plans/TASK-lien-ket-hai-chieu-plan.md` | `DONE` (deploy `998e756` 16/12, đã kiểm đi về trên production; còn EN, tối, điện thoại, bấm biểu đồ) | #322 → #324 | L44 |

## L46. 22/12/2026: PR #329, #330, hiển thị nhu cầu sửa tay ở Vị thế

- #329 (21/12, chỉ tài liệu): `docs/operations/du-phong-vps.md`, phương án A dự phòng khi NUC mất điện.
- Chủ dự án sửa tay nhu cầu tháng 12 của BD · 3400601 trên production. Lần 1.000 kg: DOI không đổi vì kế hoạch/ngày (35,71) thấp hơn thực tế (38,21), đúng BR-08. Lần 1.500 kg: DOI đổi thành 64,7, nhưng cột "Dự báo" vẫn hiện số của file (1.102) nên tưởng chưa nhận. Duyệt 22/12 sửa phần hiển thị.
- #330: cột "Dự báo" hiện nhu cầu tháng đang dùng, có nhãn "Sửa tay" và dòng "File: …"; hàng Σ, sắp xếp theo cùng số, thêm khóa sắp xếp "Dự báo của file"; Excel thêm cột "Nhu cầu tháng đang dùng (kg)". AC-POS-01.120 → .126. Không đổi công thức, SP, schema, thư viện.
- Kiểm: `npm test` 5554 ca PASS, CI xanh.
- Deploy 22/12 `cb5db27` run 51054773846: health UP, CSDL UP, RAM 169,7 MiB, không chạy SQL. Kiểm trên production (chỉ xem, VI sáng, 1707 px, ngày chốt 17/12): BD · 3400601 hiện "Sửa tay 1,500", "File: 1,102", "Ngưỡng 35.7%", tiêu hao/ngày 53.57, DOI 64.7; menu sắp xếp đủ 3 khóa; không có lỗi JavaScript.
- `NOT_RUN`: `test:db` (không đổi SP); mở file Excel thật; EN, giao diện tối, 375 / 768 / 1280 px trên dữ liệu thật; lưu một số sửa tay mới sau khi deploy.
- Sửa kèm: tiêu đề mục 5.10 của đặc tả (F09 đã làm, không còn "chưa làm"); bản MOCK_SV đang chạy là `981e7bc`.

Dòng bảng mục 1 chuyển từ `docs/tien-do.md` (22/12/2026, giữ nguyên văn):

| LK2D | Dấu ▲ ngày có lịch giao trên biểu đồ dự phóng và dòng "Lịch giao: 02/12 · 05/12" dưới biểu đồ (AC-POS-01.117 → .119, chỉ giao diện); LK2C đi hai chiều chi tiết cặp ↔ Kế hoạch giao, chi tiết TO (AC-POS-01.107 → .116) chuyển sang L44 | `DONE` (deploy `f6e720c` 16/12, đã kiểm trên production; còn EN, tối, 375 px, điện thoại) | #322 → #327 | L44, L45 |
