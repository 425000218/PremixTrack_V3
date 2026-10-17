# TASK-B02 — Bước 2 (F01b): quản lý tài khoản + nhật ký

Ngày: 17/10/2026 · Nhánh `dev` · Nguồn: kế hoạch mục 4 bước 2; đặc tả 3.3 (D3, A3, A6, A7, Q-052), 3.4, 5.1, E.2 F01; `FEATURE-01-auth.md`; `domain/roles-permissions.md`.

## 1. Phạm vi
- Trong:
  - `GET /users`: phân trang Tất cả/50/20/10, sắp xếp, lọc vai trò/trạng thái/nhà máy, tìm.
  - Tạo, sửa (gồm khóa, mở khóa), gán nhà máy, đặt lại mật khẩu (Q-052), xóa khi chưa có dữ liệu (D3).
  - A7, các quy tắc tự thao tác ở mục 3.4, nhật ký.
  - Hai API tra cứu tối thiểu cho ô chọn: `GET /roles`, `GET /factories` (xem D2).
  - Màn hình "Tài khoản", bảng dùng chung, router.
- Ngoài phạm vi:
  - Bước 14: tạo/sửa/xóa vai trò, ma trận quyền, `GET /permissions`, màn hình nhật ký.
  - Bước 3: danh mục đầy đủ.
- Non-goals (2.3): không quên mật khẩu, không tự đăng ký, không bắt đổi mật khẩu tạm ở lần đầu.

## 2. Quyết định (chủ dự án chốt 17/10/2026, trừ dòng ghi "agent")
| # | Quyết định |
|---|---|
| D1 | D3 coi **nhật ký thao tác** (`sys_Audit_Log.UserID`) cũng là dữ liệu: có dòng nhật ký → 409, gợi ý khóa. Không đổi schema. Nhật ký giữ nguyên. Hệ quả: chỉ xóa được tài khoản chưa đăng nhập lần nào (thường là tạo nhầm). Bảng nhật ký là bảng chỉ thêm dòng, nên không được đặt `UserID = NULL` |
| D2 | Làm sớm `GET /roles` (quyền `role.view` **hoặc** `user.view`, chỉ đọc, `usp_Role_List`) và `GET /factories` (A5: mọi người đã đăng nhập, lọc theo phạm vi nhà máy, có phân trang, `usp_Factory_List`). Bước 14 và bước 3 sẽ mở rộng. Guard thêm `@RequireAnyPermission` |
| D3 | Đặt lại mật khẩu cho người khác: thu hồi mọi token của người đó phát tới lúc đặt lại (dùng lại cơ chế D10 của bước 1) |
| D4 | Giao diện cài `react-router-dom` (có trong danh sách công nghệ) |
| D5 (agent) | Route giữ như FE: `GET/POST /users`, `PUT /users/:id`, `PUT /users/:id/factories`, `PUT /users/:id/password` (204), `DELETE /users/:id` (204). Khóa và mở khóa đi qua `isActive` của `PUT /users/:id` |
| D6 (agent) | Nhật ký SUCCESS ghi **trong SP**, cùng transaction. Hành động: `user.create`, `user.update`, `user.lock`, `user.unlock`, `user.set-factories`, `user.reset-password`, `user.delete`. FAILURE ghi từ service khi bị 403 (A7, tự thao tác) và khi xóa bị 409 vì có dữ liệu. Không ghi mật khẩu, hash |
| D7 (agent) | Tìm theo username, họ tên, email. Sắp xếp theo `username`, `fullName`, `role`, `isActive`, `createdAt`. Lọc nhà máy chỉ khớp tài khoản **được gán** nhà máy đó |
| D8 (agent) | SP vẫn giữ lớp an toàn: kiểm vai trò tồn tại, nhà máy tồn tại, vai trò `ASSIGNED` phải có ≥ 1 nhà máy, username trùng (khóa `UPDLOCK, HOLDLOCK`). Service vẫn kiểm trước bằng domain để trả lỗi rõ theo từng trường |
| D9 (agent) | `usp_User_Delete` đếm dữ liệu trong transaction (khóa dòng tài khoản). Có dữ liệu thì trả từng loại kèm số dòng và **không xóa**. Service đổi kết quả này thành 409 kèm `details`. Không có thì xóa luôn, cùng nhà máy gán và nhật ký |

## 3. Thành phần
- SQL:
  - `procedures/_types/IdList.sql` (TVP).
  - `procedures/user/usp_User_{List,Get,Create,Update,SetFactories,SetPassword,Delete}.sql`.
  - `procedures/role/usp_Role_List.sql`, `procedures/factory/usp_Factory_List.sql`.
- Server:
  - `modules/auth/`: thêm `ports.ts` (`UserAccountRepository`, `RoleRepository`); `domain/userDataUsage.ts` (nhãn loại dữ liệu D3); 7 service; `controllers/users.controller.ts`, `roles.controller.ts`; `dto/user.dto.ts`; 2 repository; decorator `RequireAnyPermission`.
  - `modules/master-data/` (mới): `GET /factories`.
- Client: `react-router-dom`; khung trang có menu theo quyền; `components/DataTable.tsx` (phân trang, sắp xếp, tìm, lọc); `users/` (trang, hộp tạo/sửa, gán nhà máy, đặt lại mật khẩu, xóa); trang "không có quyền".
- Test:
  - unit: domain, service với repository giả.
  - e2e `tests/e2e/users.e2e.test.ts`.
  - db `tests/db/users.db.test.ts` (trong transaction rồi hoàn tác).

## 4. Rủi ro
- Không có DB trên máy agent: 9 SP mới, `test:db`, chạy thật giao diện là `NOT_RUN`.
- Xóa tài khoản trong lúc có người khác vừa ghi dữ liệu tham chiếu tới tài khoản đó: khóa `UPDLOCK` vẫn để lệnh INSERT kiểm FK chen vào được. Khi đó `DELETE` vấp FK (547) và trả 500 với thông báo chung, không để dữ liệu dở. Trường hợp này rất hiếm.

## 5. Tài liệu theo 6 bước

**User Story (ADMIN / người có `user.*`)**
- US-01b.1 Tôi muốn xem danh sách tài khoản có phân trang, lọc theo vai trò, trạng thái, nhà máy và tìm theo tên để quản lý nhanh.
- US-01b.2 Tôi muốn tạo tài khoản với vai trò, nhà máy và mật khẩu tạm để người mới dùng được ngay. Không có tự đăng ký.
- US-01b.3 Tôi muốn sửa thông tin, đổi vai trò, khóa hoặc mở khóa tài khoản và có hiệu lực ngay ở request kế tiếp của người đó (A6).
- US-01b.4 Tôi muốn gán nhà máy cho tài khoản để người dùng nhà máy chỉ thấy dữ liệu của mình.
- US-01b.5 Tôi muốn đặt lại mật khẩu cho người quên mật khẩu, và mọi phiên cũ của họ phải hết hiệu lực.
- US-01b.6 Tôi muốn xóa tài khoản tạo nhầm. Tài khoản đã có dữ liệu thì hệ thống phải chặn và gợi ý khóa.
- US-01b.7 Là chủ hệ thống, tôi muốn vai trò khác ADMIN dù có quyền `user.*` cũng không tự nâng lên ADMIN được (A7).

**AC (Given-When-Then)**
| Mã | Given | When | Then |
|---|---|---|---|
| AC-01b.L1 | ADMIN | `GET /users` kèm page, pageSize, sort, order, search, role, isActive, factoryId | 200 kèm `meta`. Dòng có username, họ tên, email, vai trò (mã + tên), phạm vi, nhà máy gán, trạng thái; không có hash |
| AC-01b.L2 | — | `pageSize=15`, `sort` ngoài danh sách | 400 |
| AC-01b.L3 | Thiếu `user.view` / không token | `GET /users` | 403 / 401 |
| AC-01.05 | — | Tạo tài khoản vai trò `ASSIGNED` không có nhà máy | 400, không có dòng mới |
| AC-01b.C1 | ADMIN | Tạo tài khoản hợp lệ | 201, nhật ký `user.create` cùng transaction, không trả mật khẩu, hash |
| AC-01b.C2 | — | Vai trò lạ, nhà máy lạ, mật khẩu < 8, username sai mẫu / trùng | 400 / 400 / 400 / 400 / 409 |
| AC-01b.A7 | Vai trò khác ADMIN có `user.*` | Gán vai trò ADMIN, hoặc sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa tài khoản ADMIN | 403 + nhật ký FAILURE |
| AC-01b.U1 | ADMIN | Sửa họ tên, email, vai trò, `isActive` | 200 trả lại tài khoản, nhật ký `user.update` / `user.lock` / `user.unlock` |
| AC-01b.U2 | — | Tự khóa, tự đổi vai trò, tự hạ ADMIN | 403 |
| AC-01b.U3 | Tài khoản chưa có nhà máy | Đổi sang vai trò `ASSIGNED` | 400 |
| AC-01a.A6 | B đang đăng nhập | ADMIN khóa B / đổi vai trò của B | Request kế tiếp của B nhận 401 / 403 |
| AC-01b.F1 | Vai trò `ASSIGNED` | Gán `[]` / nhà máy lạ / hợp lệ | 400 / 400 / 200 + nhật ký |
| AC-T39.08 | — | Đặt lại mật khẩu < 8 / cho mình / hợp lệ | 400 / 400 / 204: mật khẩu mới dùng được, cũ 401, token cũ của người đó 401 |
| AC-T39.07 | — | Xóa: chưa có dữ liệu / có dữ liệu (kể cả nhật ký) / tự xóa / không có / thiếu quyền | 204 / 409 kèm `details` / 403 / 404 / 403 |
| AC-01b.R1 | Có `user.view` hoặc `role.view` | `GET /roles` | Vai trò, phạm vi, `isSystem`, số người. Thiếu cả hai quyền → 403 |
| AC-01b.FA | FACTORY gán NM 2, 5 | `GET /factories` | Chỉ có NM 2, 5 (A5) |
| AC-01b.UI | Giao diện | Màn hình Tài khoản | Bảng dùng chung (phân trang, sắp xếp, lọc, tìm). Đặt lại mật khẩu < 8 ký tự hoặc nhập lại không khớp thì không gọi API (AC-T40.07). Không có `user.view` thì không thấy menu, mở thẳng đường dẫn → "không có quyền" |

**I-P-O**: đặc tả 5.1 (các dòng tài khoản). Bản 3 bổ sung: `GET /users` có `meta` phân trang; 409 khi xóa có `details` = `[{ field: <mã loại>, message: "<nhãn>: <số> dòng" }]`.

**User Flow (quản lý tài khoản)**: ADMIN mở menu "Tài khoản" → lọc, tìm → "Tạo tài khoản" (chọn vai trò; vai trò `ASSIGNED` bắt buộc chọn nhà máy) → Lưu → dòng mới hiện trong bảng. Ở mỗi dòng có thể Sửa, Khóa/Mở khóa, Gán nhà máy, Đặt lại mật khẩu, Xóa. Xóa bị 409 thì hiện danh sách loại dữ liệu kèm nút "Khóa tài khoản".
