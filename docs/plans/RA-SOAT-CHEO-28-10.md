# Rà soát chéo toàn bộ `dev` trước đóng băng (28/10/2026)

Phạm vi: `dev` tại `18973e8` (sau PR #43), nhánh `fix/ra-soat-cheo`. Giai đoạn 1: chỉ đọc, chưa sửa code. Chưa chạy gì ghi lên SQL Server, chưa chạy `test:db`.

## 1. Kết luận

| Mức | Số phát hiện |
|---|---|
| CRITICAL | 0 |
| HIGH | 0 |
| MEDIUM | 3 (RS-01, RS-02, RS-03) |
| LOW | 12 (RS-04 → RS-15) |

- **G1–G10: đạt** trên toàn cây hiện tại (chi tiết mục 3). Không có phát hiện đụng SP hay schema, nên **không cần chủ dự án chạy lại SQL hay `test:db`** cho bất kỳ mục "sửa trước đóng băng" nào.
- Không thấy lỗi nghiệp vụ mâu thuẫn BR hay đặc tả. Một câu hỏi chính sách mới: `Q-052` (RS-12).
- Đề xuất **sửa trước đóng băng**: RS-01, RS-02, RS-03, RS-04, RS-09, RS-11 (tài liệu), RS-14. Công sức tổng khoảng 3–4 giờ, đều nhỏ.
- Số tối thiểu để đóng băng an toàn: RS-01, RS-02, RS-04 (lỗi thật, sửa vài dòng, có test).

## 2. Bảng phát hiện

Cột "SP/schema": có = phải chạy lại SQL và `test:db`. Tất cả bên dưới là **không**.

| Mã | Mức | File:dòng | Mô tả ngắn | Kịch bản gây lỗi | Đề xuất sửa | Công sức | SP/schema | Phân loại | Kết quả 28/10 |
|---|---|---|---|---|---|---|---|---|---|
| RS-01 | MEDIUM | `server/src/common/pagination/pagination.ts:36` (`page` chỉ `@Min(1)`, không `@Max`) | Số trang không có cận trên; ép sang `sql.Int` ở `Offset` (ví dụ `sql-user-account.repository.ts:77`) | `GET /api/v1/users?page=99999999999` qua kiểm `@IsInt`, offset = 2×10¹² vượt INT, driver ném lỗi tham số (không phải THROW 504xx) → bộ lọc lỗi trả **500** "Lỗi hệ thống" thay vì 400. Đúng với mọi danh sách phân trang ở SP (15 controller) | Thêm `@Max(1_000_000)` (hoặc cận hợp lý) vào `page`; test hồi quy `RS-01` ở `pagination.test.ts` và một e2e | 0,5 giờ | Không | Sửa trước đóng băng | ĐÃ SỬA |
| RS-02 | MEDIUM | `server/src/modules/auth/services/login.service.ts:67-74` | Giới hạn đăng nhập sai (5 lần/15 phút/IP) kiểm **trước** khi so mật khẩu nhưng chỉ ghi lần sai **sau** (có `await` DB và bcrypt ở giữa): kiểm và ghi không nguyên tử | Gửi 100 request đăng nhập song song cùng lúc: cả 100 đều thấy 0 lần sai, đều được thử mật khẩu; chỉ sau đó mới bị chặn 15 phút. Nghĩa là giới hạn chống dò mật khẩu chỉ có tác dụng với tấn công tuần tự | Ghi chỗ thử **trước** khi so (đặt chỗ), xóa chỗ khi đăng nhập đúng; test song song `RS-02`. Domain `loginThrottle.ts` không đổi | 1,5 giờ | Không | Sửa trước đóng băng | ĐÃ SỬA |
| RS-03 | MEDIUM | `server/src/main.ts:11`, `server/src/app.setup.ts` (không có `trust proxy`); `auth.decorators.ts:36` chỉ ghi chú | Không cấu hình `trust proxy`. Nếu triển khai sau reverse proxy (nginx, IIS), `req.ip` luôn là IP proxy | (a) 5 lần sai của **một** người khóa **mọi** người cùng IP proxy 15 phút (tự DoS); (b) nhật ký thao tác ghi sai IP. Chưa biết nơi triển khai có proxy hay không | Thêm biến `TRUST_PROXY` (mặc định tắt) vào `configuration.ts`, `.env.example`, `app.setup.ts`; hoặc chỉ ghi vào `docs/operations` nếu chốt không dùng proxy | 1 giờ | Không | Sửa trước đóng băng nếu có proxy; nếu không thì ghi vào tài liệu vận hành | ĐÃ SỬA |
| RS-04 | LOW | `server/package-lock.json` | `npm audit` (server): 6 lỗ hổng (5 high, 1 moderate): `body-parser` 2.0–2.3.0 (DoS thân nén), `multer` 2.0–2.4.0 (DoS), `fast-uri`, `@nestjs/platform-express`, `@azure/msal-node`/`@azure/identity` (kéo theo bởi `mssql`, ứng dụng dùng SQL login nên không chạy đường này). Client: 0 | `body-parser` và `multer` nằm trên đường nhận request. Multer chỉ chạy sau Guard (cần đăng nhập, `import.run`), nên rủi ro thấp | `npm audit fix` (npm báo có bản vá; chỉ nâng phiên bản trong lock, không thêm thư viện), chạy lại `npm test` và build | 0,5 giờ | Không | Sửa trước đóng băng | ĐÃ SỬA MỘT PHẦN |
| RS-05 | LOW | `server/src/modules/health/services/get-health.service.ts`; `database-connection.ts:106-130` | `GET /api/v1/health` công khai (không đăng nhập) trả tên DB, mức tương thích, thời gian phản hồi, lý do lỗi; mỗi lần gọi chạy một truy vấn DB | Người ngoài mạng nội bộ thấy tên DB (`PremixTrack_V3`) và có thể gọi dồn dập | Ghi nhận; nếu sửa: bản công khai chỉ trả `status`, bản đầy đủ cần đăng nhập | 1 giờ | Không | Ghi nhận, không sửa (mạng nội bộ; đổi hợp đồng với test `health.e2e`) | GHI NHẬN |
| RS-06 | LOW | `server/src/config/configuration.ts:111-112` | Mặc định `DB_ENCRYPT=false`, `DB_TRUST_SERVER_CERTIFICATE=true` | Kết nối tới SQL Server không mã hóa trên LAN; mật khẩu SQL login đi qua mạng (dù TDS login packet vẫn được mã hóa nhẹ) | Ghi vào `docs/operations` khuyến nghị bật `DB_ENCRYPT=true` khi có chứng chỉ; không đổi mặc định (sẽ làm hỏng môi trường hiện tại) | 0,25 giờ | Không | Ghi nhận (tài liệu) | GHI NHẬN (docs/operations mục 20) |
| RS-07 | LOW | `server/src/modules/auth/services/change-password.service.ts:46-60` | `POST /auth/change-password` không có giới hạn số lần sai mật khẩu hiện tại | Kẻ có token đánh cắp thử đoán mật khẩu hiện tại không giới hạn (chỉ có nhật ký FAILURE) | Dùng chung kho `LoginAttemptStore` theo `userId`, làm cùng RS-02 | 0,5 giờ | Không | Ghi nhận (làm kèm RS-02 nếu còn thời gian) | ĐÃ SỬA |
| RS-08 | LOW | `server/src/modules/auth/infrastructure/in-memory-stores.ts` | Token thu hồi (đăng xuất, đổi mật khẩu) và kho đăng nhập sai nằm trong bộ nhớ tiến trình | Khởi động lại server: token đã đăng xuất hoặc bị thu hồi do đổi mật khẩu **sống lại** tới 8 giờ; nhiều tiến trình thì không dùng chung. Đã ghi ở plan TASK-B01 D4, D5, D10 | Ghi nhận trong bàn giao; khóa tài khoản vẫn tức thì vì quyền đọc từ CSDL mỗi request (A6) | — | Không | Ghi nhận, không sửa (giới hạn đã chấp nhận) | GHI NHẬN |
| RS-09 | LOW | `client/src/audit/AuditPage.tsx:18`, `client/src/position/DemandOverrideSection.tsx:289`, `client/src/imports/importUi.tsx:10` | Hiển thị giờ bằng `toLocaleString('vi-VN')` không chỉ múi giờ (các màn khác đã truyền `timeZone`) | Người xem ở máy đặt múi giờ khác Asia/Ho_Chi_Minh thấy giờ nhật ký lệch so với màn khác (G9 về giao diện) | Dùng chung một hàm định dạng với `timeZone` lấy từ `/health` hoặc hằng `Asia/Ho_Chi_Minh` như `ConfigTab.tsx:93` | 0,5 giờ | Không | Sửa trước đóng băng (nếu còn thời gian) | ĐÃ SỬA |
| RS-10 | LOW | `client/src/position/DemandOverrideSection.tsx` (`GET /demand-overrides/history`), `client/src/transfers/TransferDetailPage.tsx`, 4 bảng con của `PositionDetailPage.tsx:161,203,236,265` | Bảng dạng danh sách không có phân trang/tìm/sắp xếp (skill.md mục 8). Lưới F07 đã chốt (Q-023), không tính | Lịch sử sửa nhu cầu của một cặp tăng theo thời gian; TO nhiều dòng | Ghi nhận: đây là bảng chi tiết của một đối tượng, không phải màn quản lý danh sách; thêm phân trang cho `history` nếu chủ dự án muốn tuân thủ tuyệt đối | 3 giờ | Không (SP `usp_DemandOverride_History` sẽ phải đổi nếu phân trang ở SP, thì **có**) | Ghi nhận, không sửa | GHI NHẬN |
| RS-11 | LOW | `server/src/modules/auth/controllers/roles.controller.ts:42` ("20 quyền"), `docs/domain/roles-permissions.md:72`, `docs/SRS.md:22`, đặc tả 3.3b/A4; `docs/chuyen-giao/TRUY-VET-AC.md` mục 2, 3, 4 | Lệch số liệu: code và test nói ADMIN **21** quyền, 31 mã (Q-028); tài liệu và mô tả Swagger còn 20. TRUY-VET-AC: tiêu đề mục 2, 3 ("Story chưa code") và số liệu mục 4 (51/12/32) là trước bước 12, 13, 15; vài dòng đã có test thật vẫn mang nhãn `Domain` (POS-02.3) | Người chấm đối chiếu thấy hai con số khác nhau | Sửa chuỗi Swagger ở `roles.controller.ts`, `roles-permissions.md`, `SRS.md`; cập nhật mục 4 và nhãn của TRUY-VET-AC. Đặc tả 3.3b/A4 thuộc việc chờ duyệt của Q-028, không tự sửa | 1 giờ | Không | Sửa trước đóng băng | ĐÃ SỬA |
| RS-12 | LOW | `server/src/modules/auth/services/create-role.service.ts`, `update-role.service.ts`, `domain/userRules.ts:73-79` (A7) | Không có quy tắc "không trao quyền mà mình không có". A7 chỉ chặn vai trò ADMIN. Người có `role.manage` (vai trò tự tạo) sửa vai trò của chính mình để thêm bất kỳ quyền nào; người có `user.update` gán người khác vào vai trò tự tạo có quyền mạnh | Mặc định chỉ ADMIN có `role.manage`, nên chỉ xảy ra nếu ADMIN tự cấp. Có thể là chủ ý | Cần quyết định chính sách, không tự đổi: ghi `Q-052` | — | Không | Ghi nhận, hỏi chủ dự án (Q-052) | GHI NHẬN (Q-052, PROPOSED) |
| RS-13 | LOW | `server/src/common/http/xlsx-upload.ts:16-21`, `modules/import/infrastructure/excel/read-workbook.ts:6` | Nạp Excel kiểm đuôi, chữ ký ZIP, cỡ 20 MB nén, nhưng không giới hạn cỡ giải nén/số dòng trước khi `XLSX.read` đọc toàn bộ; tối đa 10 file × 20 MB trong bộ nhớ | File xlsx dạng zip bomb từ người có `import.run` làm server hết bộ nhớ. Mô hình đe dọa: chỉ người dùng nội bộ có quyền nạp | Ghi nhận; nếu sửa: giới hạn tổng cỡ request hoặc kiểm `uncompressed size` | 2 giờ | Không | Ghi nhận, không sửa | GHI NHẬN |
| RS-14 | LOW | `client/src/position/PositionPage.tsx:73-74` và 9 chỗ tương tự (`BlocksPage.tsx:42`, `DashboardPage.tsx:81-83`, `ThresholdsTab.tsx:39`, `BlockDialogs.tsx:41`, `CatalogDialogs.tsx:222`, `AddLineDialog.tsx:46-47`, `StaleDataBanner.tsx:25`) | `.catch(() => setX([]))` nuốt lỗi khi tải danh sách chọn (nhà máy, nhóm, NCC, ngày chốt) | Lỗi mạng/500 khi mở màn hình → ô chọn trống, người dùng không biết vì sao, `Dashboard` coi là "chưa có ngày chốt" | Hiện thông báo lỗi nhẹ cạnh ô chọn (dùng chỗ `error` sẵn có của trang) | 1,5 giờ | Không | Sửa trước đóng băng (nếu còn thời gian) | ĐÃ SỬA (Dashboard, Vị thế, Tồn khóa) |
| RS-15 | LOW | `server/src/modules/position/domain/suggestDeliveries.ts:163,168`; `modules/delivery-plan/**` import `modules/import/domain/dates.js` | `oxlint` còn 2 cảnh báo `no-new-array` (mã chép từ FE, đã có test đáp án tính tay); service của module khác import `addDays` từ domain của `import` (đúng luật hướng phụ thuộc nhưng sai ranh giới module) | Không gây lỗi | Không sửa: đổi domain cần test tính tay mới (G4), không đáng rủi ro | — | Không | Ghi nhận, không sửa | GHI NHẬN |

Đã xác minh **không có lỗi** (để chủ dự án khỏi nghi ngờ): xem mục 3 và mục 4.

## 3. Chốt chặn G1–G10 trên toàn bộ source

| Chốt | Kết quả | Bằng chứng (lệnh grep trên toàn cây) |
|---|---|---|
| G1 UTF-8 / `sqlcmd -f 65001` | Đạt (phần file) | `sqlGuards.test.ts` trong 2272 test; quét `sys.sql_modules` trên DB: `NOT_RUN` (cần quyền chạy SQL) |
| G2 schema = ERD = baseline | Đạt | `schemaBaseline.test.ts` PASS |
| G3 không công thức trong SQL; công thức ở một nơi | Đạt | `database/procedures/`: 0 dòng `/ 30`, `* 30`, `ISNULL(LeadTimeDays, 7)`. Ngoài `domain/`: 0 chỗ tính DOI, mức, dự phóng ở `server/src` và `client/src` (client chỉ định dạng) |
| G4 sửa domain có test tay | Đạt | Không có thay đổi domain trong đợt này |
| G5 Guard quyền + phạm vi nhà máy, mặc định từ chối | Đạt | `AuthGuard` là `APP_GUARD` toàn cục, chỉ 3 route `@Public` (`health`, `auth/login`, `auth/logout`). Các route chỉ yêu cầu đăng nhập (không mã quyền) đều là tra cứu chung đã chốt A5 (`/factories`, `/materials`, `/suppliers`, `/factory-materials` GET, `/config/system`, `/config/thresholds`, `/position/snapshot-dates`, `/auth/me`, ...) và có lọc phạm vi cho vai trò ASSIGNED. Mọi service ghi nhận `id` từ client (`blocks/:id/release`, `purchase-requests/:id/status`, `purchase-needs/:id/status`, `transfers/:no`, `users/:id`, ngưỡng, theo dõi cặp, kế hoạch giao, sửa tay) đều gọi `canAccessFactory` hoặc truyền `OnlyUserID` xuống SP. 30/31 mã quyền dùng ở route khớp danh mục; `catalog.view` chỉ gác giao diện, `api-docs.view` chưa dùng (Q-005). Mã quyền trong code = ma trận `roles-permissions.md` (31 mã) |
| G6 non-goals (mục 2.3) | Đạt | Không thấy JRP, gom chuyến, BOM, AI, điều xe trong source |
| G7 chỉ `THROW 50400/50401/50403/50404/50409` | Đạt | 0 `RAISERROR` trong `.sql` (chỉ có chữ trong README); mọi `THROW <số>` thuộc 5 mã |
| G8 test ghi DB trong transaction hoàn tác | Đạt (phần tĩnh) | `db/*.db.test.ts` dùng `withRollback`; chạy thật: chủ dự án đã chạy 235/235 trước PR #42 |
| G9 "hôm nay" qua một hàm | Đạt | 0 `new Date()`, `Date.now()` nghiệp vụ ngoài `common/time` (2 chỗ `Date.now()` chỉ đo thời gian phản hồi); 0 `GETDATE()` nghiệp vụ trong SP. Chỗ lệch: giao diện RS-09 |
| G10 chỉ dùng tính năng SQL Server 2019 (compat 150) | Đạt | 0 `GREATEST/LEAST/DATETRUNC/GENERATE_SERIES/IS DISTINCT FROM/JSON_OBJECT/DATE_BUCKET`; chỉ có `STRING_AGG … WITHIN GROUP`, `OPENJSON`, `FOR JSON` (có từ 2016/2017). Kiểm compat trên DB: `NOT_RUN` |

Kiểm tay thêm (đạt): 127 file SP đều có `BEGIN TRY … BEGIN CATCH … THROW` (17 file trong `_types/` là kiểu bảng, không phải SP); 0 SP ghi từ hai câu trở lên mà thiếu transaction; mọi SP có `BEGIN TRAN` đều có `XACT_ABORT ON` và `ROLLBACK` trong CATCH; 0 SQL động nối chuỗi (chỉ `sp_getapplock` có tham số); `ProcedureService` chỉ nhận tên khớp `usp_<Module>_<HànhĐộng>`; `sort` của mọi DTO danh sách đi qua `IsIn` danh sách cột cho phép; `domain/` không import NestJS, TypeORM, mssql, xlsx, `process.env`; Controller không import repository; Service không import infrastructure hoặc driver.

## 4. Kết quả chạy kiểm tra thật

| Lệnh | Kết quả |
|---|---|
| `server/`: `npm run build` | PASS |
| `server/`: `npm test` | PASS: 87 file, 2272 test |
| `server/`: `npm run lint` (oxlint) | exit 0; 2 cảnh báo (RS-15) |
| `server/`: `npm audit` | 6 lỗ hổng (RS-04) |
| `client/`: `npm run build` | PASS (cảnh báo chunk > 500 kB, không phải lỗi) |
| `client/`: `npm audit` | 0 lỗ hổng |
| `server/`: `npm run test:db` | `NOT_RUN` theo yêu cầu (không ghi lên SQL Server) |
| Giao diện với DB thật | `NOT_RUN` trong phiên này (phiên Playwright khác đang đóng) |
| `xlsx` 0.20.3 (tải từ CDN SheetJS) | Không nằm trong `npm audit`; bản 0.20.3 đã vá hai lỗi đã biết của dòng 0.19 trở xuống |

Test `skipIf`: chỉ ở `tests/db/*` (bỏ qua khi chưa cấu hình DB) và một ca `auth.db.test.ts:210` (bỏ qua khi tài khoản kiểm trùng tài khoản ứng dụng). Không có `.skip`, `.todo`, `.only` trong `tests/unit` và `tests/e2e`.

## 5. Bảo mật (security-review)

| Hạng mục | Kết quả |
|---|---|
| SQL injection | Không có: mọi truy cập qua SP có tham số khai kiểu; `sort` có danh sách cho phép; không SQL động |
| XSS | Không có `dangerouslySetInnerHTML`, `innerHTML`, `eval`; React escape chuỗi |
| IDOR | Không thấy lỗ hổng; xem G5. Trả 404 trước 403 ở vài API `:id` (lộ sự tồn tại của id, bỏ qua) |
| CSRF | Không áp dụng: Bearer trong bộ nhớ, không cookie, không `localStorage` (test `clientTokenStorage.test.ts`) |
| Đăng nhập | bcrypt, thông báo chung, hash giả chống dò tên qua thời gian. Điểm yếu: RS-02, RS-03, RS-07 |
| JWT | HS256 cố định khi ký và kiểm, khóa ≥ 32 ký tự bắt buộc ở production, payload chỉ `sub`, `jti`; quyền đọc từ CSDL mỗi request |
| Upload | Giới hạn 20 MB, đuôi `.xlsx`, chữ ký ZIP, lưu bộ nhớ, file gốc đặt tên theo SHA-256 (không dùng tên client). Điểm yếu: RS-13 |
| Header, CORS | `helmet()` mặc định; không bật CORS (client cùng nguồn qua proxy Vite). Swagger `/api/docs` mở: Q-005 đã biết |
| Bí mật | `git grep` cây hiện tại: không có mật khẩu, IP nội bộ, `.env`, `.xlsx`, `storage/` được theo dõi; `noSecretsInRepo.test.ts` PASS. Chưa quét lịch sử git |
| Lỗi 500 | Không lộ SQL hay stack (`http-exception.filter.ts`); ngoại lệ là RS-01 trả 500 thay vì 400 |
| Thư viện | RS-04 |

## 6. Đối chiếu `TRUY-VET-AC.md` với test thật (việc F)

Tự động hóa bằng script (97 dòng AC): với mỗi dòng, đọc đường dẫn file test và tên ca test được trích dẫn, kiểm file có tồn tại và chuỗi tên ca có trong file.

- 0 file test được trích dẫn mà không tồn tại.
- 0 AC ghi "Test thật" mà ca test bị skip hoặc đã xóa.
- Các AC mã mới (SUP-04 → SUP-10, LOC-02, LOC-03, POS, VIE) đều có mã `AC-<US>-<n>` trong tên ca; 27 dòng của module cũ giữ tên cũ (`AC-01.xx`, `AC-03a.xx`, `AC-TO-xx`) đúng quy ước ở đầu tệp.
- Báo động giả của script: 7 dòng (ADM-03.2, SUP-04.1, SUP-05.2, SUP-10.1 → .3) trích chuỗi giao diện hoặc ghi chú trong cột "Test", không phải tên ca test; đã xem tay, ổn.
- `NOT_RUN` / `CHƯA LÀM` bị bỏ sót: không có AC nào mang trạng thái "—" nữa. Còn lại là các `NOT_RUN` có chủ đích đã ghi trong `tien-do.md` (hai lệnh khóa cạnh tranh thật, ảnh giao diện một số vai trò, đo 20 giây/10 người, SP execution plan đã chạy ở PR #43).
- Lệch tài liệu (RS-11): tiêu đề mục 2, 3 và số liệu mục 4 chưa cập nhật sau bước 12, 13, 15; POS-02.3 còn nhãn `Domain` dù đã có e2e. Không phải AC thiếu test.

## 7. Việc ngoài phạm vi, đề xuất

- `Q-052` (RS-12): Có nên chặn "người có `role.manage` trao quyền mà bản thân không có" (và người có `user.update` gán vai trò mạnh hơn mình)? Mặc định hiện tại: không chặn, chỉ ADMIN có `role.manage`. Chủ dự án chốt: giữ nguyên (ghi nhận) hay thêm quy tắc kiểu A7 cho quyền.
- Đặc tả 3.3b và 5.9 còn số cũ (ADMIN 20, 29 mã; "ADMIN, PLANNER thêm, bỏ") — đã nằm trong Q-028, chờ chủ dự án đồng ý sửa đặc tả.

## 8. Kế hoạch giai đoạn 2 (khi được duyệt)

Mỗi nhóm một commit trong cùng một PR vào `dev`, tên ca test có mã RS-xx:

1. `common/pagination` (RS-01) + test.
2. `auth` (RS-02, kèm RS-07 nếu duyệt) + test song song.
3. Cấu hình `TRUST_PROXY` (RS-03) hoặc ghi tài liệu vận hành.
4. `server/package-lock.json` bằng `npm audit fix` (RS-04), chạy lại build và test.
5. Giao diện: RS-09, RS-14.
6. Tài liệu: RS-11, ghi nhận RS-05, 06, 08, 10, 13, 15 vào `docs/open-questions.md`/`tien-do.md` mục "Rà soát chéo 28/10/2026".

Không có bước nào đụng SP hay schema.

## 9. Kết quả giai đoạn 2 (28/10/2026)

- RS-01: thêm MAX_PAGE = 1.000.000 (test RS-01 ở pagination.test.ts).
- RS-02, RS-07: không dùng "đặt chỗ" (làm đăng nhập đúng song song bị 429 nhầm, test users.e2e phát hiện); thay bằng chạy lần lượt theo khóa (IP; user:<id>) qua LoginAttemptStore.exclusive. Test RS-02 (20 request song song chỉ so mật khẩu 5 lần) và RS-07 ở authServices.test.ts.
- RS-03: biến TRUST_PROXY (số lớp proxy, mặc định 0), configuration.ts, app.setup.ts, .env.example, docs/operations mục 20; test cấu hình.
- RS-04: npm audit fix nâng 12 gói trong lock (body-parser 2.4.0, multer 2.5.0, fast-uri 3.1.9, @nestjs/platform-express...), không đổi package.json. Còn 2 high: @azure/msal-node qua tedious (@types/mssql), npm không có bản vá trong khoảng phiên bản (không làm --force); ứng dụng dùng SQL login nên không chạy đường MSAL. Ghi nhận.
- RS-09, RS-14: client không có bộ test riêng; kiểm bằng build.
- RS-11: số quyền ADMIN 21 ở Swagger, roles-permissions, SRS; TRUY-VET-AC mục 2, 3, 4. Đặc tả 3.3b thuộc Q-028.
