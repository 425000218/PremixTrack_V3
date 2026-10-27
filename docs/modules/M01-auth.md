# M01 — `auth` (F01 Xác thực, tài khoản, phân quyền)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** Phạm vi: F01a, F01b đã có; F01c (phân quyền động, màn hình vai trò) đã có (bước 14, 27/10/2026). Nguồn I-P-O đầy đủ: đặc tả 5.1.

## 1. Story và AC
ALL-01, ALL-02 (`ĐÃ CÓ`); ADM-01, ADM-02 (`ĐÃ CÓ`); ADM-03 nhật ký (xem M09); ADM-04 phân quyền (`ĐÃ CÓ`, bước 14). AC: `AC-ALL-01.1 → .4`, `AC-ALL-02.1 → .3`, `AC-ADM-01.1 → .4`, `AC-ADM-02.1 → .3`, `AC-ADM-04.1 → .5`. Truy vết test: `TRUY-VET-AC.md`.

## 2. Flow
UF-01 (đăng nhập, đặc tả 6.2), UF-10 (tài khoản), UF-12 (vai trò).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Đăng nhập (`POST /auth/login`) | username, password không rỗng | bcrypt, `IsActive`, giới hạn 5 lần sai/15 phút/IP | 200 người dùng + quyền; sai/khóa → 401 một thông báo chung; quá giới hạn → 429 + `Retry-After`; thiếu trường → 400 |
| Xem mình (`GET /auth/me`) | token | Đọc lại người dùng + vai trò + quyền mỗi request (A6) | 200; 401 |
| Đổi mật khẩu (`POST /auth/change-password`) | currentPassword, newPassword ≥ 8 | Thu hồi token cũ, phát token mới | 200 + token mới; cũ sai → 400; 401 |
| Đăng xuất (`POST /auth/logout`) | token | Thu hồi token | 200 |
| Danh sách tài khoản (`GET /users`) | page, pageSize, sort, order, search, roleCode, isActive, factoryId | `usp_User_List`, không trả hash | 200 + meta; sai tham số → 400; 403 |
| Tạo (`POST /users`) | username, fullName, email, roleCode, factoryIds, mật khẩu tạm | A7; vai trò `ASSIGNED` phải có nhà máy | 201; 400; 403; 409 trùng |
| Sửa (`PUT /users/:id`) | fullName, email, roleCode, isActive | Quy tắc tự thao tác (3.4), A7 | 200; 400; 403; 404 |
| Gán nhà máy (`PUT /users/:id/factories`) | factoryIds | Vai trò `ASSIGNED` không được còn 0 nhà máy | 200; 400; 403 |
| Đặt lại mật khẩu (`PUT /users/:id/password`) | newPassword ≥ 8 | Không cho chính mình; thu hồi token người đó | 204; 400; 403 |
| Xóa (`DELETE /users/:id`) | — | Chỉ khi chưa có dữ liệu (D3) | 204; 409 kèm loại dữ liệu và số dòng; 403; 404 |
| Danh sách vai trò (`GET /roles`) | — | `usp_Role_List` | 200 (quyền `role.view` hoặc `user.view`); 403 |
| Danh mục quyền (`GET /permissions`) | — | Đọc danh mục mã trong code | 200; 403 |
| Tạo, sửa, xóa vai trò (`POST/PUT/DELETE /roles`) | mã (chỉ khi tạo), tên, mô tả, phạm vi, mã quyền | A1 → A4; một transaction (TVP `PermissionCodeList`) | 201/200/204; 400; 403 (ADMIN hệ thống); 409 (trùng, còn người dùng); 404 |

## 4. SP và migration
Đã có: `usp_Auth_GetUserForLogin`, `usp_Auth_GetCurrentUser`, `usp_Auth_ChangePassword`, `usp_Auth_CreateInitialAdmin`, `usp_User_*` (7), `usp_Role_List`. F01c (bước 14): `usp_Role_Get`, `usp_Role_Create`, `usp_Role_Update`, `usp_Role_Delete`, `usp_Role_List` (đã sửa: lọc, tìm, sắp xếp, phân trang, hai tập), kiểu TVP `PermissionCodeList`. Không làm `usp_Role_SetPermissions` (`PUT /roles/:code` đã thay quyền trong một transaction). Bước 5a (xong 26/10/2026): seed ma trận mới (59 → 54 dòng) và migration `003_permission_matrix_5a.sql` (chờ chủ dự án chạy), mã `audit.view`, A4 đổi (ADMIN bộ 20 quyền cố định trong code, `ADMIN_PERMISSIONS`).

## 5. Quyền và phạm vi nhà máy
`user.view/create/update/delete`, `role.view`, `role.manage`; `GET /roles` mở cho `role.view` hoặc `user.view`. Tài khoản ASSIGNED: danh sách nhà máy theo phạm vi (A5). A6: quyền đọc từ CSDL mỗi request. A7 và tự thao tác: `domain/userRules.ts` (chép FE).

## 6. Danh sách (GV-08)
Tài khoản: lọc vai trò, trạng thái, nhà máy; tìm tên đăng nhập, họ tên; sắp xếp; phân trang Tất cả/50/20/10. Vai trò: lọc phạm vi, tìm mã, tên, mô tả, sắp xếp, phân trang Tất cả/50/20/10 (bước 14; màn hình Tài khoản gọi `pageSize=all`).

## 7. Audit
Đăng nhập (thành công, thất bại), đổi mật khẩu, tạo/sửa/khóa/xóa tài khoản, gán nhà máy, đặt lại mật khẩu; bước 14: tạo/sửa/xóa vai trò, đổi quyền (kèm giá trị cũ/mới trong `Detail`, Q7).

## 8. Swagger
`/auth/login`, `/auth/logout`, `/auth/me`, `/auth/change-password`, `/users` (+ `/:id`, `/:id/factories`, `/:id/password`), `/roles`; mỗi endpoint khai Bearer (trừ login) và mã lỗi.

## 9. Test phải có
Domain: `userRules`, `userDataUsage`, `loginThrottle` (đã có). API: 401/403/200 theo vai trò, A6, A7 (đã có `e2e/auth.e2e.test.ts`, `e2e/users.e2e.test.ts`). CSDL: `db/auth.db.test.ts`, `db/users.db.test.ts` (đã có). F01c đã có: `unit/roleRules.test.ts`, `e2e/roles.e2e.test.ts`, `db/roles.db.test.ts`. Tên test mới chứa mã AC (D4).

## 10. Phụ thuộc
Không phụ thuộc module khác. Mọi module khác phụ thuộc `auth` ở mức Guard, decorator. Phụ thuộc dữ liệu: `master-data` (nhà máy, cho phạm vi ASSIGNED).
