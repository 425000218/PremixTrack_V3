# Nhật ký prompt và làm việc với AI — PremixTrack bản 3

Sinh viên: Đặng Bắc Nam · Cập nhật: 17/10/2026 · Công cụ: Claude Code (agent lập trình) · Phạm vi: bước 0 → bước 3 và các PR quy trình (`dev`, PR #1 → #4).

## 0. Cách đọc nhật ký

- Mỗi mục là **một prompt quan trọng**, viết theo cấu trúc **Context – Task – Constraint** (C-T-C). Câu chữ được biên soạn lại từ yêu cầu giao cho agent ở đầu từng phiên và từ các quyết định chốt trong phiên (ghi ở `docs/tien-do.md`, `docs/plans/TASK-B0*-plan.md`). Phần bối cảnh dài (đường dẫn tài liệu) được rút gọn.
- Sau prompt là 5 phần: **Vì sao dùng prompt này** · **AI trả về gì** · **AI sai hoặc yếu ở đâu** · **Sinh viên sửa thế nào** · **Bằng chứng** (commit, file, test).
- Nhiều ràng buộc lặp lại ở mọi prompt (3 lớp, chỉ dùng stored procedure, không bí mật trong repo…) không viết lại mỗi lần, vì đã được "đóng gói" vào file quy tắc mà agent tự nạp đầu phiên: `AGENTS.md`, `.agent/rules.md`, `.skill/skill.md`, `.skill/Architechture.md` và 3 skill trong `.claude/skills/`. Mục 1 nói về cách làm này.
- Không có mật khẩu, chuỗi kết nối, địa chỉ máy chủ trong file này (test `noSecretsInRepo` quét cả file này).

## 1. Chiến lược prompting tổng thể

| Kỹ thuật | Cách áp dụng trong dự án | Tác dụng |
|---|---|---|
| Ràng buộc cố định ghi thành file | `.agent/rules.md` (MUST/SHOULD/MAY), chốt chặn G1–G10 trong skill `verify-change` | Không phải nhắc lại ở từng prompt; AI không "quên" quy tắc giữa phiên |
| Nguồn đáp án rõ ràng | Bản PremixTrack-FE là **đáp án nghiệp vụ** (chỉ đọc); khung giảng viên ở `.skill/` | AI không tự bịa công thức, chỉ chép kèm test |
| Một task một phiên, một nhánh, một PR | `AGENTS.md` mục "Phiên làm việc" | Ngữ cảnh ngắn, dễ review diff |
| Bắt AI lập plan trước khi code | `docs/plans/TASK-Bxx-plan.md`: phạm vi, quyết định D/E, AC Given-When-Then | Sinh viên duyệt quyết định trước, sửa hướng sớm |
| Bắt báo `NOT_RUN` thay vì PASS giả | Quy tắc "Kiểm chứng" trong `.agent/rules.md` | Phân biệt rõ cái đã chạy thật với cái chưa chạy |
| Đột biến code để kiểm test | Yêu cầu AI cố ý làm hỏng một chỗ, xem test có FAIL không, rồi khôi phục | Chứng minh test bắt được lỗi thật, không phải test "luôn xanh" |
| Hỏi lại thay vì đoán | Mâu thuẫn hoặc thiếu thông tin → ghi `Q-xxx` vào `docs/open-questions.md` | AI không chọn ngầm một bên |

---

## Prompt 1 — Dựng khung NestJS 3 lớp và review phần khung của Premix_GE

**Context:** Bản 3 phải xây lại theo khung bắt buộc của giảng viên: NestJS + TypeORM gọi stored procedure + SQL Server 2019 (mức tương thích 150) + React 19 + Tailwind 4, Clean Architecture 3 lớp. Có sẵn hai nguồn: bản PremixTrack-FE (đáp án nghiệp vụ) và dự án `Premix_GE` (đã có khung NestJS). Chủ dự án chốt C5: được chép phần khung từ GE nhưng phải review từng file.

**Task:** Dựng `server/` (NestJS, tiền tố `/api/v1`, gói phản hồi chuẩn, Exception Filter, log truy cập, phân trang, hàm "hôm nay", `GET /health`) và `client/` (Vite + React 19 + Tailwind 4, proxy `/api`). Với mỗi file lấy từ GE: ghi kết quả review (dùng được / lỗi gì) và cách đem sang.

**Constraint:** Mỗi chức năng là một module `controllers/ → services/ + domain/ + ports.ts → repositories/ + infrastructure/`; `domain/` không import NestJS, TypeORM, `process.env`. Không chép module nghiệp vụ, SP, schema, seed của GE. Không có bí mật mặc định trong code. Server phải chạy được khi chưa có DB. Chỉ dùng thư viện trong danh sách công nghệ.

- **Vì sao dùng prompt này:** Chép thẳng khung GE thì nhanh, nhưng khung đó viết cho dự án khác. Bắt AI review **từng file** và ghi lại kết quả biến việc chép thành việc kiểm tra có bằng chứng.
- **AI trả về gì:** Bảng review 9 file của GE và bộ khung mới. Server mở kết nối DB muộn (`manualInitialization`), `/health` báo `NOT_RUN` khi chưa có `.env`. Test `architecture.test.ts` kiểm hướng phụ thuộc của `domain/`.
- **AI (và khung GE do AI sinh trước đó) sai ở đâu:** Bảng review tìm ra 7 lỗi trong khung GE:
  1. `ProcedureService` lấy pool của driver kể cả khi có QueryRunner, nên SP "trong transaction" **thực ra chạy ngoài transaction**. Không khai kiểu tham số. Nhận tên SP bất kỳ.
  2. Cấu hình DB **có mật khẩu mặc định trong code**, DB mặc định là `PremixTrack_DB` (của dự án khác), server sập khi không kết nối được DB.
  3. Interceptor đoán gói phản hồi theo tên trường `data`/`meta`, nên dữ liệu nghiệp vụ có trường `data` bị gói sai.
  4. Exception Filter **không đổi `THROW 504xx` thành mã HTTP**, lấy chữ "Bad Request" làm mã lỗi.
  5. Logging interceptor chỉ ghi request thành công, bỏ sót request lỗi.
  6. DTO phân trang nhận `pageSize` bất kỳ.
  7. Hàm ngày đọc `process.env` ngay trong hàm, `diffDays` dùng `Math.abs` (sai dấu).
- **Sinh viên sửa thế nào:** Không chép, mà yêu cầu viết lại từng phần:
  - `server/src/database/procedure.service.ts` tạo Request trên chính đối tượng `Transaction`, bắt buộc khai kiểu, chỉ nhận tên khớp `^usp_[A-Za-z]+_[A-Za-z0-9]+$`.
  - `config/configuration.ts` không có giá trị mặc định cho bí mật và **từ chối khởi động** khi `DB_NAME` là DB cũ.
  - `common/http/api-response.ts` dùng `instanceof` thay vì đoán tên trường.
  - Log truy cập chuyển thành middleware ghi khi response kết thúc.
  - Hàm "hôm nay" thay bằng `todayIn` của bản FE.
  - Bỏ CORS mở cho mọi origin vì client dùng proxy.
- **Bằng chứng:** commit `3d18848` (Bước 0); bảng review ở `docs/lich-su/tien-do-lich-su.md` mục 2; test `procedure-name.test.ts`, `configuration.test.ts`; chạy thử server với `DB_NAME` của DB cũ → từ chối khởi động.

## Prompt 2 — Exception Filter đổi THROW 504xx sang HTTP, lỗi 500 không lộ SQL

**Context:** Chủ dự án chốt C4: mọi thao tác dữ liệu qua `dbo.usp_<Module>_<HànhĐộng>`, lỗi nghiệp vụ trong SP chỉ bằng `THROW 50400/50401/50403/50404/50409` (chốt chặn G7). Filter của GE không xử lý được các mã này.

**Task:** Viết `common/http/http-exception.filter.ts` đổi lỗi SQL Server sang gói lỗi chuẩn `{ success:false, error }`: 50400 → 400, 50401 → 401, 50403 → 403, 50404 → 404, 50409 → 409; trùng khóa 2601/2627 → 409; mọi lỗi khác → 500 với thông báo chung.

**Constraint:** Lỗi 500 không được lộ câu SQL, tên bảng, host. Có test unit cho từng mã. Gói lỗi dùng chung cho cả lỗi validate của `ValidationPipe`.

- **Vì sao dùng prompt này:** Nếu SP báo lỗi nghiệp vụ mà filter trả 500, người dùng không biết mình sai gì; ngược lại nếu filter trả nguyên thông báo SQL thì lộ cấu trúc CSDL. Prompt nêu rõ bảng ánh xạ để AI không tự chọn.
- **AI trả về gì:** Filter có bảng ánh xạ mã → HTTP, nhận diện lỗi trùng khóa, thêm 429 (`TooManyRequestsError`) ở bước 1.
- **AI sai hoặc yếu ở đâu:** Thói quen mặc định của AI (thấy ở khung GE) là lấy trường `error` của Nest làm mã lỗi và trả thẳng `message` của lỗi gốc. Với lỗi từ driver `mssql`, `message` chứa nguyên văn lỗi SQL Server.
- **Sinh viên sửa thế nào:** Yêu cầu test riêng: lỗi SQL lạ phải ra 500 với thông báo chung; kiểm chạy thật với DB cấu hình nhưng không tới được → `/health` báo `DOWN` kèm mã `ESOCKET`, **không lộ host**.
- **Bằng chứng:** `server/tests/unit/http-exception.filter.test.ts`; `docs/lich-su/tien-do-lich-su.md` mục 3 bảng "Kiểm tra đã chạy" (dòng DB không tới được, route không có → 404 gói lỗi chuẩn).

## Prompt 3 — Chép hàm domain từ bản FE kèm test, không viết lại

**Context:** Bản FE đã có 35 file hàm thuần (vị thế tồn kho, dự phóng, gợi ý đặt hàng, kế hoạch giao…) cùng test. Đây là phần nghiệp vụ khó nhất và đã được kiểm bằng đáp án tính tay. Quy tắc G4: không viết lại domain đã có.

**Task:** Chép 35 file domain vào `server/src/modules/<module>/domain/` và 19 file test, 2 fixture JSON vào `server/tests/`. Sau khi chép, diff từng file với bản gốc.

**Constraint:** Chỉ được đổi import (`core/errors` → `common/errors.js`), không đổi logic. Không sửa bản FE (chỉ đọc). Công thức chỉ nằm ở `domain/`; SQL và giao diện không tính lại (G3).

- **Vì sao dùng prompt này:** AI có xu hướng "cải tiến" code khi chép (đổi tên biến, gộp hàm, sửa cảnh báo lint). Với công thức nghiệp vụ, mỗi thay đổi nhỏ có thể làm sai số dự phóng mà không ai nhận ra. Prompt khóa cứng "chỉ đổi import" và bắt diff.
- **AI trả về gì:** 35 file domain, 19 file test, ghi bảng nguồn → đích.
- **AI sai hoặc yếu ở đâu:**
  - NestJS 12 là ESM thuần, nên mọi import tương đối phải có đuôi `.js`. Bản chép đầu không chạy được cho tới khi thêm đuôi vào cả 35 file.
  - Lint báo 2 cảnh báo `no-new-array` trong `suggestDeliveries.ts`; cách "dễ" là sửa code cho hết cảnh báo, tức là sửa domain.
- **Sinh viên sửa thế nào:** Chấp nhận việc thêm `.js` là thay đổi cơ học (ghi rõ trong tiến độ). **Giữ nguyên 2 cảnh báo lint**, không sửa domain chép từ FE. Yêu cầu diff: cả 35 file giống bản FE nếu bỏ phần đổi import.
- **Bằng chứng:** commit `3d18848`; `docs/lich-su/tien-do-lich-su.md` mục 3 "Nguồn đã chép"; `npm test` sau bước 0: 263 test từ 19 file chép của FE PASS; `architecture.test.ts` kiểm `domain/` không import framework.

## Prompt 4 — Chốt chặn tĩnh cho file SQL (G1, G3, G7, G10, bảng chỉ thêm dòng)

**Context:** CI không có SQL Server, nên lỗi trong file `.sql` chỉ lộ ra khi chủ dự án chạy tay. Các bẫy đã gặp ở bản cũ: chữ tiếng Việt hỏng vì sai mã hóa (G1), công thức nghiệp vụ lọt vào SQL như `/ 30` hay `ISNULL(LeadTimeDays, 7)` (G3), dùng `RAISERROR` (G7), dùng hàm chỉ có ở SQL Server 2022 như `GREATEST` (G10). Hai bảng `sys_Audit_Log`, `fact_Demand_Override` chỉ được thêm dòng.

**Task:** Viết `server/tests/unit/sqlGuards.test.ts` quét mọi file trong `database/`: không chữ hỏng, không công thức, không `RAISERROR`, không hàm 2022, SP đúng quy ước tên và có `TRY/CATCH`; với hai bảng chỉ thêm dòng thì không có `UPDATE`/`DELETE`.

**Constraint:** Chạy trong `npm test` (CI chạy được). Không bắt nhầm. Phải chứng minh test bắt được lỗi bằng cách cố ý tạo file hỏng.

- **Vì sao dùng prompt này:** Test tĩnh là cách duy nhất để CI kiểm SQL khi không có máy chủ CSDL.
- **AI trả về gì:** Bộ test quét file, cùng test so số bảng, CHECK, FK, UNIQUE với `database/baseline.json` (G2).
- **AI sai hoặc yếu ở đâu:** Quét bằng biểu thức chính quy dễ bỏ sót (sửa bảng qua bí danh `UPDATE a … FROM sys_Audit_Log a`) hoặc bắt nhầm (`INSERT` nhật ký đứng ngay sau `UPDATE` một bảng khác).
- **Sinh viên sửa thế nào:** Yêu cầu thêm đúng hai ca biên đó vào test. Bắt AI làm "đột biến": tạo tạm một SP có `GREATEST`, `/ 30`, `RAISERROR` và chữ hỏng, xác nhận test báo FAIL, rồi xóa file tạm.
- **Bằng chứng:** commit `16ea4b0`; test "nhận ra sửa, xóa trực tiếp và qua bí danh; không bắt nhầm INSERT nhật ký sau UPDATE bảng khác" trong `sqlGuards.test.ts`; `docs/lich-su/tien-do-lich-su.md` mục 3: đột biến làm 4 test FAIL như mong đợi.

## Prompt 5 — Stored procedure có TRY/CATCH, transaction, THROW 504xx (bước 1)

**Context:** Bước 1 (F01a: đăng nhập, xem mình, đổi mật khẩu). Khung giảng viên bắt buộc: thao tác dữ liệu qua SP, có `TRY/CATCH`, nhiều bước có transaction. Skill `change-database` đã có mẫu SP.

**Task:** Viết 5 SP: `usp_Audit_Write`, `usp_Auth_GetUserForLogin`, `usp_Auth_GetCurrentUser`, `usp_Auth_ChangePassword`, `usp_Auth_CreateInitialAdmin`.

**Constraint:**
- `SET NOCOUNT ON; SET XACT_ABORT ON;`, `BEGIN TRY … BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH`.
- Lỗi nghiệp vụ chỉ `THROW 504xx`.
- Chỉ một SP được trả hash mật khẩu, và hash không ra API.
- Đổi mật khẩu ghi nhật ký **trong cùng transaction**.
- Tạo ADMIN đầu tiên không được tạo trùng khi chạy đồng thời.
- Login ứng dụng chỉ có `EXECUTE` (không `SELECT` thẳng bảng).

- **Vì sao dùng prompt này:** Nhiều ràng buộc bảo mật cùng lúc. Nêu từng ràng buộc thành câu kiểm được giúp viết test tương ứng.
- **AI trả về gì:** 5 SP; `usp_Auth_CreateInitialAdmin` khóa `UPDLOCK, HOLDLOCK` để không có hai ADMIN; `usp_Auth_GetCurrentUser` trả người dùng + vai trò + phạm vi + nhà máy + quyền trong một lần gọi, không có hash.
- **AI sai hoặc yếu ở đâu:** Trên máy agent không có SQL Server, nên **5 SP chưa được SQL Server kiểm cú pháp lần nào** khi bàn giao. AI dễ báo "xong" chỉ dựa vào test tĩnh.
- **Sinh viên sửa thế nào:** Bắt ghi `NOT_RUN` cho mọi phần chạy trên DB. Viết sẵn `tests/db/auth.db.test.ts` (12 test: cột trả về, quyền 4 vai trò, nhật ký cùng transaction, THROW 50400/50401/50409, login ứng dụng không đọc được `sys_User`) để chạy khi có DB. Lệnh chạy SP soạn sẵn để chủ dự án tự duyệt và chạy.
- **Bằng chứng:** commit `e15b98f`; `database/procedures/auth/`, `database/procedures/audit/`; plan TASK-B01 mục D6 (`git show 6efc713:docs/plans/TASK-B01-plan.md`); ngày 17/10/2026 chủ dự án dựng DB và `test:db` PASS (mục Prompt 12).

## Prompt 6 — JWT + Guard toàn cục mặc định từ chối

**Context:** Đặc tả yêu cầu kiểm đăng nhập, quyền và phạm vi nhà máy ở server cho mọi API, mặc định từ chối (G5). Quyền phải đọc lại từ CSDL mỗi request (A6) để khóa tài khoản hay đổi vai trò có hiệu lực ngay.

**Task:** Làm `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/logout`. Guard toàn cục: mọi route cần đăng nhập trừ route gắn `@Public()`; quyền gắn bằng `@RequirePermission('<mã>')`. Kiểm 401 trước, 403 sau.

**Constraint:**
- JWT HS256 cố định khi ký và khi kiểm; payload chỉ có `sub` và `jti`.
- `JWT_SECRET` ≥ 32 ký tự đọc từ `.env`. Thiếu khóa ở production thì không khởi động.
- Client giữ token **chỉ trong bộ nhớ** (không localStorage, sessionStorage, cookie).
- Không dùng `@nestjs/testing` (không có trong danh sách công nghệ).

- **Vì sao dùng prompt này:** Lỗ hổng JWT phổ biến nhất là chấp nhận `alg: none` hoặc đổi thuật toán. Prompt ghi rõ thuật toán cố định để có thể viết test tấn công.
- **AI trả về gì:** Module `auth` 3 lớp, bcrypt 12 vòng, e2e 30 test qua HTTP thật (controller, Guard, service, bcrypt, JWT thật; repository giả).
- **AI sai hoặc yếu ở đâu:** Test e2e dùng repository giả nên **không kiểm được SP thật**. Nếu không nói rõ, báo cáo dễ bị hiểu là "đã kiểm phân quyền trên DB".
- **Sinh viên sửa thế nào:**
  - Bắt ghi rõ giới hạn của e2e. Thêm fixture `seedRoles.ts` và test tĩnh so fixture với **file** seed `02_sys_Role.sql`, để quyền giả khớp ma trận thật.
  - Thêm test tĩnh `clientTokenStorage.test.ts` thay cho kiểm bằng trình duyệt tự động (Playwright chưa được duyệt).
  - Đột biến: bỏ `algorithms: ['HS256']`, thêm `sessionStorage` vào client → test FAIL.
- **Bằng chứng:** commit `e15b98f`; `server/tests/e2e/auth.e2e.test.ts` (401 khi không token, token rác, hết hạn, HS512, `alg: none`, sai khóa); plan TASK-B01 mục D1–D3, D8 (`git show 6efc713:docs/plans/TASK-B01-plan.md`).

## Prompt 7 — Giới hạn số lần đăng nhập sai, không ghi bí mật vào log

**Context:** Đặc tả 5.1, 6.2: chống dò mật khẩu. Danh sách công nghệ không có `express-rate-limit` hay `@nestjs/throttler`.

**Task:** Viết hàm thuần `auth/domain/loginThrottle.ts` (5 lần sai trong 15 phút theo IP, lần thứ 6 → 429 kèm `Retry-After`, kể cả mật khẩu đúng) và kho đếm trong bộ nhớ.

**Constraint:** Không thêm thư viện. Domain có test bằng đáp án tính tay. Lần bị chặn 429 không ghi nhật ký (tránh bị lợi dụng làm đầy bảng). Log và nhật ký không chứa mật khẩu, token, hash.

- **Vì sao dùng prompt này:** Tự viết thay vì thêm thư viện chưa duyệt. Đặt luật đếm vào domain để test được bằng đáp án tính tay.
- **AI trả về gì:** `loginThrottle.ts` + test; `TooManyRequestsError` → 429.
- **AI sai hoặc yếu ở đâu:** Hai điểm dễ bị bỏ sót:
  - Đọc IP từ header `X-Forwarded-For` thì kẻ tấn công tự đặt header để né giới hạn.
  - Logger của Nest ghi cả body request khi lỗi, có thể kéo theo mật khẩu.
- **Sinh viên sửa thế nào:** Yêu cầu test e2e: `X-Forwarded-For` giả không né được 429; log và nhật ký không chứa mật khẩu. Đột biến: tắt chặn 429; `console.log` mật khẩu; ghi mật khẩu qua `Logger` → test FAIL. Vấn đề IP thật sau reverse proxy chưa giải được, ghi thành câu hỏi Q-006 thay vì đoán.
- **Bằng chứng:** `server/tests/unit/loginThrottle.test.ts`; `auth.e2e.test.ts` ca (8), (9), (10); `docs/open-questions.md` Q-006.

## Prompt 8 — Lỗi thu hồi token trong cùng một giây (logic khó)

**Context:** Bước 1 chốt D10: đổi mật khẩu thì thu hồi mọi token phát trước lúc đổi, kể cả ở máy khác. Ở bước 2 (đặt lại mật khẩu cho người khác, D3) test e2e lộ ra lỗi chập chờn: đăng nhập lại ngay sau khi đặt lại mật khẩu thì token mới đôi khi bị 401.

**Task:** Tìm nguyên nhân, sửa, và thêm test hồi quy chạy ổn định (không phụ thuộc may rủi về thời gian).

**Constraint:** Không đổi lựa chọn của chủ dự án (vẫn trả token mới cho phiên hiện tại). Thời hạn token vẫn đúng 8 giờ. Nêu đánh đổi và phương án thay thế.

- **Vì sao dùng prompt này:** Đây là lỗi phụ thuộc thời gian, chỉ xuất hiện khi hai việc rơi vào cùng một giây. Prompt yêu cầu test xác định được (đóng băng đồng hồ) thay vì chạy lại cho tới khi xanh.
- **AI trả về gì:** Nguyên nhân: `iat` của JWT chỉ chính xác tới **giây**. Mốc thu hồi và token mới cùng một giây thì so sánh `iat <= mốc` coi token mới cũng bị thu hồi.
- **AI sai hoặc yếu ở đâu:** Bản đầu ở bước 1 không lường trước độ phân giải giây của `iat`; test bước 1 không gặp lỗi vì các bước cách nhau đủ lâu.
- **Sinh viên sửa thế nào:**
  - Chọn cách sửa: `LoginService` phát token với `iat` là giây kế tiếp khi mốc thu hồi nằm trong cùng giây (`issuedAfterForLogin`). `TokenRevocationStore` thêm `revokedUpTo`.
  - Yêu cầu AI chứng minh `exp` vẫn đúng 8 giờ (thư viện tính `exp` từ chính `iat` này), có test unit kiểm.
  - Ghi hai phương án thay thế vào plan: miễn thu hồi riêng `jti` của token mới; hoặc bắt đăng nhập lại.
- **Bằng chứng:** commit `ac8b4b6` (Bước 2); plan TASK-B01 mục D10 (`git show 6efc713:docs/plans/TASK-B01-plan.md`); `docs/lich-su/tien-do-lich-su.md` mục 3c "Sửa lỗi bước 1 lộ ra ở bước này"; `server/tests/unit/jwtTokenService.test.ts`, `authServices.test.ts`.

## Prompt 9 — Phân trang, sắp xếp, lọc, tìm kiếm cho mọi bảng danh sách

**Context:** `.skill/skill.md` mục 8 bắt buộc: mọi bảng quản lý danh sách có phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm kiếm. Bước 2 làm danh sách tài khoản, bước 3 làm 4 danh mục.

**Task:** Helper phân trang dùng chung ở server; SP danh sách nhận tham số trang, sắp xếp, lọc, tìm; bảng dùng chung `client/src/ui/DataTable.tsx`.

**Constraint:**
- `pageSize` chỉ nhận đúng `all/50/20/10`; tham số sai → 400.
- Không dùng SQL động (không nối chuỗi vào câu SQL); cột sắp xếp nằm trong danh sách cho phép.
- Từ khóa tìm phải thoát ký tự đặc biệt của `LIKE`.

- **Vì sao dùng prompt này:** Sắp xếp động là chỗ AI hay viết SQL động nối chuỗi tên cột, mở đường cho SQL injection.
- **AI trả về gì:** `common/pagination/pagination.ts` (`PAGE_SIZES = ['all','50','20','10']`); SP sắp xếp bằng `CASE`; thoát `%`, `_`, `[` khi tìm; `DataTable` dùng lại ở màn hình Tài khoản và Danh mục.
- **AI sai hoặc yếu ở đâu:** Khung GE (AI sinh) nhận `pageSize` bất kỳ và có bí danh `limit` gây rối. Nếu chỉ yêu cầu "có phân trang" mà không nêu tập giá trị, AI giữ cách làm đó.
- **Sinh viên sửa thế nào:** Nêu cứng tập giá trị và cấm SQL động trong prompt. Yêu cầu e2e 7 kiểu tham số sai → 400. Kiểm trên trình duyệt: số dòng/trang, sắp xếp, sang trang 2 gửi đúng query; bề rộng 375px không cuộn ngang trang.
- **Bằng chứng:** commit `ac8b4b6`, `c99c298`; `server/tests/unit/pagination.test.ts`; `users.e2e.test.ts`, `catalog.e2e.test.ts`; `docs/lich-su/tien-do-lich-su.md` mục 3c, 3d.

## Prompt 10 — Xóa tài khoản khi đã có nhật ký (quy tắc mâu thuẫn với ràng buộc dữ liệu)

**Context:** Đặc tả D3: chỉ xóa tài khoản khi chưa có dữ liệu, có dữ liệu thì gợi ý khóa. Nhưng `sys_Audit_Log.UserID` có khóa ngoại tới `sys_User`, mà nhật ký là bảng chỉ thêm dòng (không sửa, không xóa).

**Task:** Đưa ra các phương án xử lý xóa tài khoản đã có nhật ký, nêu hệ quả của từng phương án, chờ chủ dự án chọn rồi mới làm.

**Constraint:** Không đổi schema. Không vi phạm bảng chỉ thêm dòng. Có dữ liệu thì trả 409 kèm chi tiết từng loại dữ liệu. Không tự chọn khi quy tắc chưa rõ.

- **Vì sao dùng prompt này:** Đây là chỗ hai quy tắc đúng chặn nhau. Bắt AI liệt kê phương án thay vì tự giải quyết ngầm.
- **AI trả về gì:** Các hướng: đặt `UserID = NULL`, xóa theo khóa ngoại, hay coi nhật ký là dữ liệu.
- **AI sai hoặc yếu ở đâu:** Hai hướng "kỹ thuật" quen thuộc (`SET NULL`, xóa theo) đều **sửa hoặc xóa dòng nhật ký**, tức là phá chính quy tắc bảng chỉ thêm dòng. AI không tự nhận ra nếu không được nhắc ràng buộc này.
- **Sinh viên sửa thế nào:** Chốt D1 bước 2: nhật ký cũng tính là dữ liệu. Hệ quả ghi rõ: chỉ xóa được tài khoản chưa đăng nhập lần nào. `usp_User_Delete` đếm dữ liệu trong transaction, có thì trả từng loại và không xóa; service đổi thành 409 kèm `details`. Giao diện hiện hộp thoại 409 có nút "Khóa tài khoản".
- **Bằng chứng:** commit `ac8b4b6`; plan TASK-B02 mục D1, D9 (`git show 6efc713:docs/plans/TASK-B02-plan.md`); e2e "xóa có dữ liệu → 409 kèm chi tiết"; đột biến "bỏ A7 khi xóa" → test FAIL.

## Prompt 11 — Phạm vi nhà máy ở danh mục (bước 3)

**Context:** Bước 3 (F02a) làm 4 danh mục chỉ xem. Tài khoản phạm vi `ASSIGNED` chỉ thấy nhà máy được gán. Chưa rõ phạm vi có áp vào nguyên liệu và nhà cung cấp không.

**Task:** Làm `GET /materials` (+ `/categories`), `/suppliers`, `/factory-materials`, mở rộng `/factories`; màn hình "Danh mục" 4 tab.

**Constraint:** Hỏi chủ dự án trước về phạm vi của nguyên liệu, nhà cung cấp. `factoryId` ngoài phạm vi → 403; không truyền thì tự lọc theo nhà máy được gán. Chỉ có route `GET` (không thêm, sửa, xóa danh mục trên web, BR-31).

- **Vì sao dùng prompt này:** Phạm vi dữ liệu là chỗ dễ rò rỉ (IDOR). Prompt buộc hỏi thay vì đoán.
- **AI trả về gì:** 4 SP chỉ đọc, 4 service, 3 controller, màn hình 4 tab có trạng thái đang tải / trống / lỗi + "Thử lại". Chủ dự án chốt E2: NL và NCC không gắn nhà máy, ai cũng thấy (như bản FE).
- **AI sai hoặc yếu ở đâu:** Khi thêm dịch vụ mới cần `CATALOG_REPOSITORY`, test cũ `users.e2e.test.ts` (đăng ký cả nhóm `MASTER_DATA_SERVICES`) làm Nest dừng tiến trình khi khởi tạo. AI phải sửa test cũ, và có nguy cơ "sửa cho qua".
- **Sinh viên sửa thế nào:** Chỉ cho phép thu hẹp đăng ký về đúng `ListFactoriesService`, không làm yếu kiểm tra. Đột biến: bỏ 403 khi `factoryId` ngoài phạm vi; bỏ lọc cặp theo nhà máy gán → mỗi đột biến làm 2 test FAIL. Swagger kiểm 4 đường dẫn chỉ có `GET`.
- **Bằng chứng:** commit `c99c298` (PR #3); plan TASK-B03 mục E2, E6 (`git show 6efc713:docs/plans/TASK-B03-plan.md`); `server/tests/e2e/catalog.e2e.test.ts`.

## Prompt 12 — Test CSDL trong sandbox transaction rồi hoàn tác

**Context:** Cần kiểm SP trên SQL Server thật nhưng không được để lại dữ liệu rác, không được đụng hai DB của dự án khác (`PremixTrackDB`, `PremixTrack_DB`). G8: test ghi dữ liệu chỉ chạy trong transaction rồi hoàn tác.

**Task:** Viết `server/tests/db/dbSandbox.ts` với `withRollback` và các file `*.db.test.ts` (schema, auth, users, catalog), chạy bằng `npm run test:db`.

**Constraint:** Luôn `ROLLBACK`, kể cả khi test thành công. Từ chối chạy trên DB không phải `PremixTrack_V3`. Chưa có DB thì test báo `skipped`, không báo PASS. Kiểm thêm: login ứng dụng không `SELECT` được bảng. Mã dữ liệu thử dạng `ZZ…` để không trùng dữ liệu thật.

- **Vì sao dùng prompt này:** Tách test cần DB khỏi `npm test` để CI chạy được, mà vẫn có đường kiểm thật khi chủ dự án có DB.
- **AI trả về gì:** `withRollback(pool, work)` mở transaction, chạy, luôn hoàn tác; ca lỗi chạy trong `withRollback` riêng. Từ bước 0 đến 3, `test:db` báo `skipped` có lý do.
- **AI sai hoặc yếu ở đâu:** AI không có DB nên không tự kiểm được; mọi SP viết ở bước 1–3 chỉ được kiểm tĩnh tới ngày 17/10/2026.
- **Sinh viên sửa thế nào:** Tự dựng DB `PremixTrack_V3` bằng SSMS. Tạo login test riêng (không dùng login của dự án cũ). Chạy `test:db` lần đầu: 38/40 (xem Prompt 13).
- **Bằng chứng:** `server/tests/db/dbSandbox.ts`, `sandbox.db.test.ts`; `docs/lich-su/tien-do-lich-su.md` mục 3e: G1 (`sys.sql_modules`), G2, G8, G10 chạy thật trên DB đều PASS.

## Prompt 13 — Sửa test nhạy collation tiếng Việt

**Context:** Lần đầu chạy `npm run test:db` trên DB thật (collation `Vietnamese_100_CI_AS_SC_UTF8`): 38/40 PASS, 2 test FAIL. Chủ dự án nghi là lỗi SP.

**Task:** Xác định 2 test fail do SP hay do test. Nếu do test thì sửa test, chứng minh test sau sửa vẫn bắt được lỗi thật.

**Constraint:** Không làm yếu test để cho qua. Không sửa SP khi SP không sai. Làm trên nhánh riêng `chore/test-db-collation`, PR riêng.

- **Vì sao dùng prompt này:** Khi test đỏ, phản xạ của AI thường là nới điều kiện. Prompt đặt yêu cầu ngược lại: tìm đúng nguyên nhân, test vẫn phải bắt được lỗi.
- **AI trả về gì:** Cả 2 lỗi nằm ở **test do AI viết**, không ở SP:
  1. Quét chữ hỏng G1 dùng `LIKE N'%Ã%'`. Dưới collation không phân biệt hoa thường và dấu kiểu tiếng Việt, mẫu này khớp cả chữ `ã` đúng (trong "đã"), nên báo nhầm 11 SP.
  2. Test "đủ 5 SP của bước 1" so thứ tự tên. Collation tiếng Việt xếp "Ch" là một chữ, đứng sau "C", nên `CreateInitialAdmin` đứng trước `ChangePassword`.
- **AI sai ở đâu:** Viết truy vấn kiểm tra mà ngầm giả định collation nhị phân kiểu tiếng Anh. Lỗi không thể lộ ra trước khi có DB thật.
- **Sinh viên sửa thế nào:** Thêm `COLLATE Latin1_General_BIN` vào 4 truy vấn tên SP / quét G1, thêm mẫu `Ä‘` vào quét G1. Bắt kiểm hai chiều: chuỗi hỏng mẫu vẫn bị bắt (1 dòng), chuỗi đúng không bị bắt (0 dòng). So nhị phân: 0 SP hỏng.
- **Bằng chứng:** commit `dcd76c4` (PR #4); `docs/lich-su/tien-do-lich-su.md` mục 3e; sau sửa `test:db` 5 file / 40 test PASS, `npm test` 687 PASS.

## Prompt 14 — CI GitHub Actions và test quét bí mật

**Context:** Chủ dự án chốt quy trình PR bản nhẹ (17/10/2026): mỗi task một nhánh con và một PR vào `dev`. Cần CI tự kiểm mỗi PR. Công cụ quét bí mật bên ngoài (gitleaks) chưa có trong danh sách công nghệ; secret scanning của GitHub cho repo private cần gói trả phí.

**Task:** Viết `.github/workflows/ci.yml` (Node 24: `server/` chạy `npm ci`, build, `npm test`, lint; `client/` chạy `npm ci`, build; `npm audit` chỉ cảnh báo) và test tĩnh `server/tests/unit/noSecretsInRepo.test.ts`.

**Constraint:** Không dùng secret trong CI, không chạy `test:db`. Test quét mọi file git theo dõi và file mới chưa bị `.gitignore` chặn. Không bắt nhầm `.env.example` hay chỗ giữ chỗ dạng `<mật khẩu>`. Có ca tự kiểm bộ lọc. Phải chứng minh bằng đột biến.

- **Vì sao dùng prompt này:** Thay một công cụ chưa duyệt bằng test viết trong stack đã duyệt; chạy ngay trong `npm test` nên CI kiểm được.
- **AI trả về gì:** Workflow 2 job `server (build, test, lint)`, `client (build)`; test quét 3 mẫu: biến bí mật có giá trị ở đầu dòng, mật khẩu trong chuỗi kết nối, khóa riêng PEM; cấm file `.env` thật.
- **AI sai hoặc yếu ở đâu:** Biểu thức quét ban đầu dễ bắt nhầm code hợp lệ (gán biến môi trường trong test, đọc mật khẩu từ biến môi trường) hoặc bắt nhầm chỗ giữ chỗ trong tài liệu hướng dẫn.
- **Sinh viên sửa thế nào:** Yêu cầu ca "tự kiểm" trong chính test: các chuỗi phải bị bắt và các chuỗi hợp lệ không bị bắt. Thử đột biến: thêm bí mật giả → test FAIL. `npm audit` để `continue-on-error`, vì lỗ hổng ở thư viện phụ thuộc không nên chặn mọi PR. Ghi CI vào danh sách công nghệ, chờ giảng viên duyệt.
- **Bằng chứng:** commit `15569fe`, `98b97b2` (PR #1); `docs/lich-su/tien-do-lich-su.md` mục 2b PR-3, PR-4; chính file nhật ký này cũng đi qua test quét khi mở PR.

---

## 2. Tổng hợp điểm yếu của AI và cách khắc phục

| # | Điểm yếu quan sát được | Ví dụ trong dự án | Cách khắc phục đã áp dụng |
|---|---|---|---|
| 1 | Sinh code "chạy được" nhưng sai ngữ nghĩa | `ProcedureService` của GE chạy SP ngoài transaction (Prompt 1) | Review từng file, viết lại; test kiểm Request tạo trên `Transaction` |
| 2 | Đặt giá trị mặc định tiện lợi cho bí mật | Mật khẩu mặc định trong cấu hình GE (Prompt 1) | Quy tắc "không mặc định cho bí mật"; `noSecretsInRepo.test.ts` (Prompt 14) |
| 3 | Đoán thay vì kiểm kiểu | Interceptor đoán gói phản hồi theo tên trường (Prompt 1) | Dùng `instanceof` |
| 4 | "Cải tiến" code khi chép | Muốn sửa cảnh báo lint trong domain FE (Prompt 3) | Khóa "chỉ đổi import", diff với bản gốc |
| 5 | Không lường giới hạn kỹ thuật ngầm | `iat` chỉ chính xác tới giây (Prompt 8); collation tiếng Việt (Prompt 13) | Test xác định được; kiểm trên môi trường thật |
| 6 | Chọn giải pháp kỹ thuật phá quy tắc nghiệp vụ | `SET NULL` trên bảng nhật ký chỉ thêm dòng (Prompt 10) | Bắt liệt kê phương án, chủ dự án chốt |
| 7 | Báo xong khi chưa kiểm thật | SP chưa chạy trên SQL Server (Prompt 5, 12) | Bắt buộc ghi `NOT_RUN`, sinh viên tự chạy `test:db` |
| 8 | Sửa test cho qua khi test đỏ | Test cũ vỡ khi thêm dịch vụ (Prompt 11); test collation (Prompt 13) | Quy tắc "không làm yếu test"; đột biến chứng minh test vẫn bắt lỗi |
| 9 | Viết SQL động, nhận tham số tự do | `pageSize` bất kỳ, sắp xếp nối chuỗi (Prompt 9) | Danh sách giá trị cho phép, `CASE` trong SP |

## 3. Bài học về prompting

1. **Ràng buộc kiểm được tốt hơn ràng buộc chung chung.** "Bảo mật JWT" cho kết quả mơ hồ; "HS256 cố định, payload chỉ `sub` và `jti`, `alg: none` → 401" cho ra code và test cụ thể.
2. **Nói rõ nguồn đáp án.** Khi AI biết bản FE là đáp án và chỉ được chép, phần công thức khó nhất không bị sai.
3. **Yêu cầu AI chứng minh test có tác dụng.** Đột biến code mỗi lần một chỗ là cách rẻ nhất để biết test không "luôn xanh".
4. **Tách "AI làm" và "người duyệt".** Lệnh ghi lên SQL Server, merge PR, chọn quy tắc nghiệp vụ: AI soạn, sinh viên quyết. Nhờ vậy các lỗi ở Prompt 10, 12, 13 được chặn trước khi vào `dev`.
5. **Ghi quy tắc vào file thay vì nhắc trong chat.** `.agent/rules.md` và skill giúp mọi phiên mới bắt đầu với cùng ràng buộc.
