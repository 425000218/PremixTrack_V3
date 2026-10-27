# TASK-B17 — Bước 14: F01c phân quyền động + M09 xem nhật ký (kế hoạch, 27/10/2026)

Nguồn: `docs/modules/M01-auth.md`, `M09-audit.md`, `USER-STORIES.md` (US-ADM-03, US-ADM-04), `TRUY-VET-AC.md`, `USER-FLOWS.md` (UF-12), đặc tả 3.3 (A1 → A4), 5.1, E.2, BR-53.

## 1. Danh sách AC của bước 14

Chỉ US-ADM-03 và US-ADM-04 còn ghi "bước 14" (đã rà `USER-STORIES.md`, `TRUY-VET-AC.md`, `USER-FLOWS.md`, `nghiem-thu-6-buoc.md`).

| AC | Nội dung | Làm ở | Kiểm bằng |
|---|---|---|---|
| AC-ADM-03.1 | ADMIN mở "Nhật ký", lọc ngày, người, hành động; thấy thời điểm, tài khoản, IP, hành động, đối tượng, kết quả, chi tiết | SP `usp_Audit_List`, `GET /audit-logs`, màn hình Nhật ký | `db/audit`, e2e, Playwright |
| AC-ADM-03.2 | Chi tiết 4 nhóm hành động có giá trị cũ/mới trong `Detail` JSON ≤ 1000 ký tự (BR-53) | Đã ghi ở F06, F04b, F07; đổi quyền ghi ở SP vai trò (Q-026); giao diện hiển thị theo khóa BR-53 | `db/roles`, e2e, Playwright |
| AC-ADM-03.3 | Không nút, không API sửa hoặc xóa nhật ký | Không có route; `sqlGuards` chặn UPDATE/DELETE | e2e (không có route), `sqlGuards` |
| AC-ADM-03.4 | Không `audit.view` → 403 | Guard | e2e |
| AC-ADM-04.1 | Tạo vai trò: mã, tên, phạm vi, tick quyền, một transaction, gán được ở màn hình Tài khoản | `usp_Role_Create`, `POST /roles`, màn hình Phân quyền | `db/roles`, e2e, Playwright |
| AC-ADM-04.2 | Bỏ một quyền → request kế tiếp của người thuộc vai trò bị 403 (A6) | `usp_Role_Update`; quyền đọc CSDL mỗi request | `db/roles` (`usp_Auth_GetCurrentUser`), e2e |
| AC-ADM-04.3 | Mã sai mẫu, trùng mã hoặc tên, mã quyền lạ → 400 hoặc 409, không ghi gì | `roleRules` (A1, A2) + SP | unit, `db/roles`, e2e |
| AC-ADM-04.4 | ADMIN: sửa quyền, phạm vi, xóa → 403 | Service + SP (50403) | unit, `db/roles`, e2e |
| AC-ADM-04.5 | Xóa vai trò còn người dùng → 409 kèm số người | `usp_Role_Delete` trả `UserCount`, Service đổi 409 | `db/roles`, e2e |

## 2. SP và migration

Không đổi schema, không migration, `baseline.json` không đổi.

- Mới: `_types/PermissionCodeList`, `role/usp_Role_Get`, `usp_Role_Create`, `usp_Role_Update`, `usp_Role_Delete`, `audit/usp_Audit_List`.
- Sửa: `role/usp_Role_List` (thêm lọc, tìm, sắp xếp, phân trang; trả hai tập như `usp_Factory_List`).
- Không làm `usp_Role_SetPermissions` của E.2 (dự kiến): `PUT /roles/:code` thay cả tên, phạm vi, quyền trong một transaction nên SP riêng chỉ trùng việc.

## 3. API

| Endpoint | Quyền | Ghi chú |
|---|---|---|
| `GET /roles` | `role.view` hoặc `user.view` | Thêm phân trang, lọc phạm vi, tìm, sắp xếp; màn hình Tài khoản gọi `?pageSize=all` |
| `GET /permissions` | `role.view` | Danh mục quyền từ code (A1): mã, nhóm, nhãn, cờ ADMIN; client không giữ danh mục riêng |
| `POST /roles`, `PUT /roles/:code`, `DELETE /roles/:code` | `role.manage` | Service: `roleRules` (A1, A2), ADMIN → 403 có nhật ký FAILURE; SP: 50403/50404/50409 |
| `GET /audit-logs` | `audit.view` | page, pageSize, sort, order, search, userId, action, entityType, result, fromDate, toDate (theo `APP_TIMEZONE`, đổi sang UTC ở Service); mặc định mới nhất trước; che mật khẩu, token, hash ở `Detail` |

## 4. Quyết định nhỏ (đảo ngược được)

- Lọc `action`, `entityType` khớp phần đầu (vd `user` khớp `user.create`), tránh phải có thêm API liệt kê hành động.
- Module mới `server/src/modules/audit/` (M09); `common/audit` vẫn là nơi duy nhất ghi.
- Q-026 (ghi gì vào `Detail` khi sửa vai trò): làm theo BR-53, không chặn.
