# M06 — `blocks` (F06 Tồn bị khóa)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** Đã code ở bước 8 (SP, API, giao diện; nhánh `feat/b11-ton-bi-khoa`). Nguồn: đặc tả 5.6, 6.5, 6.8.

## 1. Story và AC
LOC-02, VIE-03 (phần khóa). AC: `AC-LOC-02.1 → .5`, `AC-VIE-03.1, .2`.

## 2. Flow
UF-04 (khóa, mở khóa; đặc tả 6.8).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Danh sách lệnh khóa (`GET /blocks`) | page, pageSize, sort, factoryId, materialId, status (ACTIVE / RELEASED), search (mã NL, tên NL, lý do); **không có `snapshotDate`**: trạng thái chỉ suy ra từ `EndDate` (domain `blockStatus`) | `usp_Block_List`; trạng thái suy ra từ `EndDate` (BR-28, đặc tả 6.5) | 200 + meta; 403 ngoài phạm vi; 400 |
| Khóa hàng (`POST /blocks`) | factoryId, materialId, blockedKg (số nguyên > 0), reason ≤ 250, startDate (mặc định ngày chốt đang xem) | BR-28, BR-28a: tổng lệnh đang khóa + lệnh mới ≤ SOH, trong **cùng transaction** (`UPDLOCK, HOLDLOCK`); chưa có SOH → không khóa | 201; 400 kèm số kg tối đa còn khóa được; 403; 404 |
| Mở khóa (`POST /blocks/:id/release`) | endDate ≥ startDate, note (tùy chọn, chỉ vào nhật ký vì không có cột riêng) | Ghi EndDate, người mở, thời điểm (BR-28) | 200; 400 thiếu hoặc sai ngày; 409 lệnh đã mở; 404; 403 |

## 4. SP và migration
Chưa có: `usp_Block_List`, `usp_Block_Create`, `usp_Block_Release` (TRY/CATCH, transaction, ghi nhật ký cùng transaction, chỉ THROW 504xx). Không đổi schema. Nạp lại SOH cùng ngày chốt không xóa lệnh khóa (AC-06.03).

## 5. Quyền và phạm vi nhà máy
`block.view` (4 vai trò; FACTORY nhà máy gán); `block.create`, `block.release` (PLANNER, FACTORY nhà máy gán) sau bước 5a; ADMIN bỏ.

## 6. Danh sách (GV-08)
Lệnh khóa: lọc nhà máy, trạng thái; tìm mã NL, lý do; sắp xếp; phân trang Tất cả/50/20/10.

## 7. Audit
Khóa, mở khóa: giá trị cũ/mới ở `Detail` (Q7).

## 8. Swagger
`GET /blocks`, `POST /blocks`, `POST /blocks/:id/release` (đúng như dự kiến).

## 9. Test phải có
Domain (đã có): `blockRules` (AC-T27.01, AC-06.04, AC-T27.02, AC-06.05). Thêm đáp án BR-28a: tồn 184,8 tấn, đã khóa 66 + 33, khóa thêm 100 → từ chối, tối đa 85,8 tấn (đặc tả mục 15). API: 401/403, 409 mở khóa lần hai, 404. CSDL (`withRollback`): hai lệnh khóa cạnh tranh không vượt SOH.

## 10. Phụ thuộc
`import` (SOH), `position` đọc lệnh khóa qua SP. Không phụ thuộc mã module khác.
