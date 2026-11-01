# FEATURE-01 — Xác thực và phân quyền
Status: DRAFT
Owner: chủ dự án
Source: M03 ("phân quyền theo vai trò và theo nhà máy"); handoff mục 4, 9; SQL `sys_User`, `sys_User_Factory`
Ưu tiên: M · Sprint 1 (khung `requireAuth`), Sprint 3 (đủ chức năng)

## Mục tiêu và phạm vi
Chỉ người có tài khoản mới dùng được hệ thống; mỗi người chỉ làm đúng vai trò và chỉ thấy nhà máy được giao.
- Trong: đăng nhập, đăng xuất, xem thông tin mình, đổi mật khẩu; Admin tạo, sửa, khóa tài khoản và gán nhà máy.
- Chưa làm: tự đăng ký, quên mật khẩu qua email, SSO, nhật ký thao tác.

## Người dùng và điều kiện trước
Mọi vai trò (đăng nhập, đổi mật khẩu); người có quyền `user.*` (quản lý tài khoản), `role.*` (vai trò, phân quyền) — dữ liệu khởi tạo: chỉ ADMIN. Vai trò và quyền của vai trò lưu ở CSDL, ADMIN tạo, sửa (TASK-039). Quyền: `domain/roles-permissions.md`.

## Đầu vào
| Chức năng | Trường | Bắt buộc | Kiểm tra |
|---|---|---|---|
| Đăng nhập | username, password | Có | Không rỗng |
| Đổi mật khẩu | currentPassword, newPassword | Có | Mật khẩu cũ đúng; mới tối thiểu 8 ký tự (chủ dự án chốt 10/10/2026) |
| Tạo tài khoản | username, fullName, email (tùy chọn), role, factoryIds, mật khẩu tạm | Có, trừ email | Username duy nhất; role thuộc 4 giá trị; FACTORY phải có ≥ 1 nhà máy |

## Luồng thành công
> Bản 3 (Q-012 Hybrid, 01/11/2026) khác dự án cũ ở ba bước dưới đây; phần còn lại của file này viết cho bản FE.

1. Người dùng nhập tên và mật khẩu → server so hash → trả access token JWT 15 phút trong body (giữ trong bộ nhớ trang) + thông tin người dùng (không có hash), đặt cookie refresh token `HttpOnly; Secure (production); SameSite=Strict; Path=/api/v1/auth`, sống 7 ngày; server chỉ lưu SHA-256 của refresh token.
2. Mỗi request sau: Guard đọc `Authorization: Bearer` → gắn người dùng → kiểm vai trò và phạm vi nhà máy. Access token hết hạn hoặc tải lại trang: giao diện gọi `POST /auth/refresh` (xoay vòng, dùng lại token cũ thì thu hồi cả user).
3. Đăng xuất: thu hồi access token và refresh token trong CSDL, xóa cookie. Đổi mật khẩu, đặt lại mật khẩu, khóa, xóa tài khoản: thu hồi mọi refresh token của người đó. Story: `US-ALL-03`.

## Quy tắc và quyền
BR-29; `domain/roles-permissions.md` mục 2 và 3; DEC-06.

## Lỗi và trường hợp biên
- Sai tên hoặc mật khẩu: một thông báo chung, không nói sai phần nào.
- Tài khoản bị khóa: không đăng nhập được; phiên đang mở bị từ chối ở request kế tiếp (`requireAuth` đọc lại tài khoản mỗi request; chốt 10/10/2026).
- Quá 5 lần sai trong 15 phút từ một IP: chặn tạm (chốt 10/10/2026).
- Admin tự khóa hoặc tự hạ quyền chính mình: từ chối (403). Nhờ vậy luôn còn ít nhất một ADMIN đang hoạt động.

## Acceptance Criteria
- AC-01.01: Đăng nhập đúng → nhận cookie; `GET /auth/me` trả đúng người dùng, không có trường mật khẩu, hash, token.
- AC-01.02: Gọi bất kỳ API nghiệp vụ không có cookie → 401.
- AC-01.03: Người FACTORY gọi API với nhà máy ngoài phạm vi → 403; API danh sách chỉ trả nhà máy của họ.
- AC-01.04: VIEWER gọi API nạp file hoặc tạo chặn tồn → 403, CSDL không đổi.
- AC-01.05: Admin tạo tài khoản FACTORY không có nhà máy → 400, không có dòng mới.
- AC-01.06: Đổi mật khẩu với mật khẩu cũ sai → 400; mật khẩu cũ vẫn đăng nhập được.
- AC-01.07: Sau đăng xuất, gọi API → 401.

## Vị trí trong kiến trúc
Domain: `User`, `Role`, `canAccessFactory`, `hasPermission`. Application: `Login`, `ChangePassword`, `CreateUser`, `UpdateUser`, `SetUserFactories`, `SetUserPassword`, `DeleteUser`, `ListRoles`, `CreateRole`, `UpdateRole`, `DeleteRole`, `ListPermissions`; cổng `UserRepository`, `UserAccountRepository`, `RoleRepository`, `PasswordHasher`, `TokenService`. Infrastructure: MSSQL, bcrypt, JWT. HTTP: middleware `requireAuth`, `requirePermission`, `requireFactoryScope` (dùng chung cho mọi module). Danh mục mã quyền: `auth/domain/permissions.ts`; vai trò → quyền: `sys_Role_Permission` (DM-27, TASK-039); quy tắc vai trò `roleRules.ts`, tài khoản `userRules.ts` (A7).
Tận dụng code cũ: giao diện `LoginGate`, `AuthModal`, `UserManagementModal` (bỏ cột mật khẩu); logic bcrypt, cookie trong `server/routes/authRoutes.ts`.

## Liên kết
API: `architecture/api-contract.md` (FEATURE 01). Dữ liệu: `sys_User`, `sys_User_Factory`, `sys_Role`, `sys_Role_Permission`. UI: `ui/screens-flows.md`.

## Câu hỏi chưa chốt
Q-009 phần vai trò đã chốt (giữ 4 vai trò, TASK-038); RBAC động: 4 vai trò thành dữ liệu khởi tạo, ADMIN thêm vai trò (TASK-039). Q-052 chốt (Admin đặt lại mật khẩu).
