# M09 — `audit` (Nhật ký thao tác; dùng chung `server/src/common/audit/`)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Ghi** nhật ký: đã có (`usp_Audit_Write`, cổng `AuditWriter`, mọi module gọi). **Xem** nhật ký (màn hình, API): đã có (bước 14, 27/10/2026, F01c). Nguồn: đặc tả E.2 ("Hệ thống"), E.3 bước 14, GV-09.

## 1. Story và AC
ADM-03. AC: `AC-ADM-03.1 → .8` (.5 → .8: hiển thị chi tiết ở giao diện, UI-7).

## 2. Flow
Không có flow riêng (chỉ đọc; xem `USER-FLOWS.md` mục 1).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Ghi nhật ký (nội bộ, không có endpoint) | userId, hành động, đối tượng, kết quả (SUCCESS/FAILURE), IP, `Detail` JSON ≤ 1000 ký tự | `usp_Audit_Write` chỉ INSERT, **cùng transaction** với thao tác ghi; không ghi mật khẩu, token, hash | — |
| Xem nhật ký (`GET /audit-logs`) | page, pageSize, sort, order, search, fromDate, toDate (theo múi giờ ứng dụng), userId, action và entityType (khớp phần đầu), result | `usp_Audit_List` | 200 + meta (thời điểm, tài khoản, IP, hành động, đối tượng, kết quả, chi tiết); 400; 403 thiếu `audit.view` |

Sửa hoặc xóa nhật ký: không có API, không có nút; bảng chỉ thêm dòng (G2a, AC-ADM-03.3).

## 4. SP và migration
Đã có `usp_Audit_Write`. `usp_Audit_List` (bước 14, chỉ đọc). Không đổi schema (Q7: giá trị cũ/mới nằm trong `Detail` JSON, không thêm cột). Mã quyền mới `audit.view`: migration ở bước 5a.

## 5. Quyền và phạm vi nhà máy
`audit.view`: ADMIN. Phạm vi: ADMIN thấy toàn bộ.

## 6. Danh sách (GV-08)
Nhật ký: lọc người, hành động, đối tượng, khoảng ngày, kết quả; tìm; sắp xếp; phân trang Tất cả/50/20/10.

## 7. Audit
Chính module này. Danh sách hành động phải ghi (4 nhóm có giá trị cũ/mới, Q7): sửa tay nhu cầu, khóa/mở khóa, lưu kế hoạch giao (tóm tắt), đổi quyền. Hành động khác ghi hành động, đối tượng, kết quả.

## 8. Swagger
`GET /audit-logs`.

## 9. Test phải có
CSDL: `usp_Audit_Write` chỉ INSERT (đã có `unit/sqlGuards.test.ts`, G2a); `usp_Audit_List` đọc đúng, lọc đúng. API: 401, 403 thiếu `audit.view`, không có route sửa hoặc xóa (đã có: `e2e/roles.e2e.test.ts`, `db/audit.db.test.ts`, `unit/auditView.test.ts`). Log không chứa mật khẩu, token (đã có ở `e2e/auth.e2e.test.ts`).

## 10. Phụ thuộc
Không phụ thuộc module nghiệp vụ; mọi module gọi `common/audit`. Khóa ngoại `UserID` tới `sys_User` (D1 bước 2: tài khoản đã có nhật ký không xóa được).
