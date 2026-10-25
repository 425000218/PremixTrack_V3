# M10 — `transfer` (Tra cứu Điều chuyển nội bộ, TO)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Đã code** (PR #8). Nguồn: BR-42 → BR-47, `docs/plans/TASK-TO-plan.md`. Gói này ghi lại hiện trạng để đủ 10 mục; chi tiết triển khai ở plan.

## 1. Story và AC
LOC-04 (`ĐÃ CÓ`), VIE-03 (phần TO). AC: `AC-LOC-04.1 → .4`, `AC-VIE-03.1`.

## 2. Flow
UF-05 (đặc tả 6.9).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Danh sách TO (`GET /transfers`) | page, pageSize (all/50/20/10), sort, order, search (số TO, mã NL), trạng thái, kho đến, chỉ đang đi đường | `usp_Transfer_List`; trạng thái và "Đi đường lâu" tính ở `domain/transferStatus.ts` (BR-43, BR-44) | 200 + meta; dòng chưa xuất xếp cuối khi sắp xếp ngày xuất; 400; 401; 403 |
| Chi tiết TO (`GET /transfers/:transferNumber`) | số TO | `usp_Transfer_GetByNumber`; trạng thái tổng hợp; Kg xuất, Kg nhận (BR-47: không `PostedQtyKg`, `ScrappedQtyKg`) | 200; 404; 403 TO không liên quan nhà máy gán (BR-45) |

## 4. SP và migration
`usp_Transfer_List`, `usp_Transfer_GetByNumber`; migration 001 (`cfg_System.TransitAlertDays`), 002 (quyền `transfer.view`). Bộ nạp TO thuộc M03 (bước 5).

## 5. Quyền và phạm vi nhà máy
`transfer.view` (4 vai trò). FACTORY chỉ thấy TO có kho đi hoặc kho đến thuộc nhà máy gán (BR-45, BR-46).

## 6. Danh sách (GV-08)
Có đủ phân trang, sắp xếp, lọc, tìm (cả API lẫn giao diện).

## 7. Audit
Không (chỉ đọc).

## 8. Swagger
`GET /transfers`, `GET /transfers/{transferNumber}`.

## 9. Test (đã có)
Domain `unit/transferStatus.test.ts`; SQL tĩnh `unit/transferSql.test.ts`; API `e2e/transfer.e2e.test.ts` (AC-TO-01 → 04); CSDL `db/transfer.db.test.ts` (`test:db` PASS 65/65, 25/10/2026). Chưa chạy: giao diện PLANNER, VIEWER; TO đi đường từ 7 ngày (dữ liệu mẫu không có).

## 10. Phụ thuộc
`auth`, `master-data` (nhà máy cho phạm vi). Dữ liệu do `import` ghi. Liên kết sang màn hình Vị thế chưa làm (module M04 chưa có).
