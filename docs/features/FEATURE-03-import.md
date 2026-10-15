# FEATURE-03 — Nạp Master Data và file ERP
Status: DRAFT (nguồn file CONFIRMED theo DEC-10; chi tiết PROPOSED)
Owner: chủ dự án
Source: M03 ("nạp file Excel từ ERP ... có kiểm tra lỗi"); DEC-10 → DEC-17 (08/10/2026); `docs/plans/PLAN-001-nguon-5-file-erp.md`; bộ mẫu `Mock_Export_Data/` (gốc thư mục dự án; tên cũ `Mock_Export_010926_061026`)
Ưu tiên: M · Sprint 1 (khung, Master, On Hand), Sprint 2 (Movement, PO Pending, POR, TO, kiểm tra chất lượng), Sprint 3 (Forecast, màn hình)

## Mục tiêu và phạm vi
Đưa dữ liệu ERP vào CSDL đúng, đủ, không trùng, không mất; báo lỗi theo dòng; phát hiện dữ liệu không khớp nhau giữa các file. Đọc file ở server (DEC-05).
- Trong: nạp Master Data; nạp bộ file của một ngày chốt (On Hand, Inventory Movement, PO Pending, PO receipt, TO); nạp Forecast; xem trước; ghi; lịch sử; lưu file gốc; kiểm tra chất lượng.
- Chưa làm: kết nối API ERP; lên lịch nạp tự động; nạp file theo dõi tay; ánh xạ cột tự học.

## Người dùng và điều kiện trước
ADMIN, PLANNER. Nạp file giao dịch cần Master Data đã nạp.

## Các file, cột, khóa
Bảng đầy đủ: PLAN-001 mục 2. Tóm tắt khác biệt cần nhớ khi viết parser:
- Dò dòng tiêu đề theo tên cột, không gán cứng (On Hand có dòng tổng phía trên, tiêu đề khoảng dòng 10; Movement tiêu đề dòng 2); `trim()` tên cột (Movement có khoảng trắng hai đầu).
- Ngày là số serial Excel, có thể kèm giờ.
- On Hand: chỉ nạp dòng `SUB INV = RAW`; dòng `TRANSIT` (`ORG CODE = <kho>-Transit`) chỉ dùng kiểm chéo (BR-15c).
- Movement: lưu nguyên số MTD (BR-15a).
- PO Pending: có cả PO và PAG (BR-19b); `Deliver remainder` lấy nguyên (BR-19).
- PO receipt: lượng = `Quantity` (BR-18a); không có số dòng PO; khoảng ngày nằm trong tên file (BR-18).
- TO: như thiết kế cũ (BR-19a, BR-20, BR-20a).
- Cột giá ở mọi file bị bỏ qua (BR-01).
- Forecast (RM Usage): ma trận nguyên liệu × nhà máy; mã theo Master; nhu cầu một tháng, nhiều version mỗi tháng; kg; tên nhà máy tách qua dòng 5–8; số dạng chữ kiểu châu Âu; cột "Total" tìm theo tên (PLAN-001 mục 2b, BR-15b). Tháng nhu cầu: mặc định tháng chứa ngày lập, người nạp đổi được (Q-007 đã chốt); nạp lại cùng version thì thay (TASK-018).

## Luồng thành công (bộ ngày chốt, Q-018 đã chốt: nạp theo bộ)
1. Người dùng chọn thư mục hoặc 5 file của một ngày chốt; hệ thống đọc ngày cut-off D từ tên file, đề xuất ngày chốt C = D−1 (BR-15e).
2. **Xem trước:** kiểm cấp file (đủ file, đủ sheet và cột), cấp dòng (mã lạ, số sai, đơn vị khác Kg, trùng khóa), kiểm chéo (BR-15d). Trả số dòng đọc, hợp lệ, lỗi, cảnh báo. Hiện kiểm chéo chạy khi **ghi bộ** (TASK-012), chưa chạy ở xem trước.
3. Không có lỗi chặn → **Ghi** (gửi lại file; server đọc và kiểm lại, không dùng kết quả xem trước), trong một transaction: tạo một `sys_Import_Batch` cho mỗi file → ghi theo `architecture/data-model.md` mục 3 → ghi cảnh báo chất lượng → lưu file gốc → commit.
4. Nạp Master Data: luồng tương tự, cập nhật theo mã (BR-31), không xóa mã đã có dữ liệu.

## Quy tắc và quyền
BR-01, BR-02, BR-15, BR-15a → BR-15e, BR-17, BR-18, BR-18a, BR-19, BR-19a, BR-19b, BR-20a, BR-21, BR-21a, BR-22, BR-22a, BR-31, BR-32.

## Lỗi và trường hợp biên
- Thiếu file trong bộ (khi nạp theo bộ): từ chối, nêu file thiếu.
- Thiếu sheet, cột bắt buộc: từ chối file, liệt kê cột thiếu.
- Mã nhà máy hoặc NL không có trong Master: lỗi dòng (BR-21).
- Ngày chốt đầu tiên nạp ở giữa tháng: lưu được, nhưng số từng ngày của ngày đó không tách được (Q-017).
- Nạp lại cùng ngày chốt: thay dữ liệu cũ, không nhân đôi.
- Nạp lại Master có mã mới: thêm; mã cũ không còn trong file: giữ, đánh dấu không còn trong Master `PROPOSED`.
- Lỗi giữa transaction: hoàn tác toàn bộ.

## Acceptance Criteria
- AC-03.01: Nạp Master mẫu → 6 nhà máy, 26 nguyên liệu, 14 NCC, 72 cặp nhà máy–NL; nạp lại lần hai không thêm dòng.
- AC-03.02: Nạp bộ ngày 061026 → `fact_Inventory_SOH` có đúng số dòng RAW của file (66 trong mẫu); không có dòng TRANSIT.
- AC-03.03: Nạp lại cùng bộ → số dòng mọi bảng không đổi.
- AC-03.04: File thiếu cột bắt buộc → từ chối, thông báo đúng tên cột, không có lần nạp mới.
- AC-03.05: Giả lập lỗi khi đang ghi → dữ liệu trước lần nạp giữ nguyên.
- AC-03.06: Ô ngày `46300` lưu thành `2026-10-05`; ngày chốt của bộ `061026` là `2026-10-05`, ngày cut-off `2026-10-06`.
- AC-03.07: Nạp hai bộ 051026 và 061026 → số Wip Issue phát sinh ngày 05/10 = MTD(05/10) − MTD(04/10) theo từng cặp.
- AC-03.08: Nạp bộ 36 ngày `Mock_Export_010926_061026` theo thứ tự → không có cảnh báo chất lượng nào (BR-15d).
- AC-03.09: PO Pending mẫu 061026 → 39 dòng, 26 dòng `DocType = PAG`.
- AC-03.10: Nạp TO lần hai với một dòng từ Shipped thành Received → dòng được cập nhật, không thêm dòng.

## Vị trí trong kiến trúc
Domain: kiểu dòng chuẩn hóa từng file, hàm kiểm dòng, hàm kiểm chéo (BR-15d). Application: `PreviewImport`, `CommitImport`, `CommitDailySet`, `ImportMasterData`; cổng `ExcelReader`, `ImportRepository`, `RawFileStorage`, `UnitOfWork`. Infrastructure: một parser cho mỗi file (hàm thuần nhận mảng dòng, test không cần CSDL), repository MSSQL, lưu file. UI: `src/features/import/ImportPage.tsx` (TASK-020): tab Bộ ngày chốt, Master Data, Forecast (chọn tháng nhu cầu), Lịch sử (cảnh báo của từng lần nạp); trình duyệt chỉ gửi file, không đọc Excel (DEC-05).

## Liên kết
API: `architecture/api-contract.md` (FEATURE 03: `batchType` chọn một trong 7 service nạp, `GET /imports/:batchId/issues`; cập nhật thêm khi chốt Q-018). Dữ liệu: `architecture/data-model.md` mục 3 và 5. Plan: PLAN-001.

## Câu hỏi chưa chốt
Q-007, Q-017. (Q-003, Q-005, Q-013, Q-018, Q-019, Q-023 đã chốt.)
