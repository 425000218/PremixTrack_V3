# FEATURE-05 — Bảng điều khiển và chi tiết nguyên liệu
Status: DRAFT
Owner: chủ dự án
Source: M03 ("bảng điều khiển tổng quan, lọc theo nhà máy và nhóm nguyên liệu")
Ưu tiên: M (bảng điều khiển), C (trang chi tiết) · Sprint 3

## Mục tiêu và phạm vi
Thấy nhanh nhà máy, NL nào sắp thiếu hoặc đang dư; đi sâu vào một cặp để hiểu lý do.
- Trong: ô tổng theo mức; ô "Tồn bị khóa" (số cặp, kg; TASK-027); ma trận NM × NL tô màu; lọc; ngày chốt và lần nạp gần nhất.
- Chưa làm: xuất báo cáo PDF, gửi thông báo.

## Người dùng
Mọi vai trò; FACTORY chỉ nhà máy được gán.

## Chỉ số
| Chỉ số | Cách tính |
|---|---|
| Số cặp theo mức | Đếm `level` từ kết quả FEATURE-04 tại C, sau khi lọc |
| Ô ma trận | DOI của cặp, màu theo mức, kèm chữ hoặc biểu tượng (không chỉ dựa màu) |
| Chi tiết (C) | Tiêu hao theo ngày trong tháng; PO pending; phiếu nhận; TO đang đi đường; DOI qua các ngày chốt đã nạp |

Không tính lại DOI hay mức ở đây (AC-04.06).

## Luồng thành công
Mở trang → mặc định ngày chốt mới nhất → thấy ô tổng và ma trận → bấm ô tổng thì mở bảng vị thế lọc theo mức → bấm ô ma trận thì mở chi tiết cặp.

## Quy tắc và quyền
Dùng kết quả FEATURE-04; phạm vi theo `domain/roles-permissions.md`.

## Trường hợp biên
Chưa có lần nạp nào → trạng thái trống có hướng dẫn nạp file (với người có quyền nạp). Ngày chốt có cặp thiếu dữ liệu → hiển thị cờ cảnh báo dữ liệu.

## Acceptance Criteria
- AC-05.01: Tổng các ô theo mức bằng số dòng của bảng vị thế cùng bộ lọc.
- AC-05.02: Bấm ô CRITICAL → bảng vị thế chỉ còn các dòng CRITICAL.
- AC-05.03: Người FACTORY chỉ thấy cột nhà máy của mình.
- AC-05.04: Trang hiện ngày chốt đang xem và thời điểm lần nạp gần nhất.
- AC-05.04b (BR-48): hôm nay − ngày chốt mới nhất > `StaleDataDays` → thanh "Dữ liệu cũ" kèm ngày chốt. Dữ liệu từ `GET /data-freshness`, component `StaleDataBanner` (plan `docs/plans/TASK-B06-plan.md`).

## Quyết định khi làm TASK-023 (chủ dự án, 10/10/2026)
- Bấm ô ma trận: chưa có trang chi tiết (C) → mở bảng vị thế lọc theo nhà máy + mã NL và tự mở khung chi tiết cặp.
- Bộ lọc chuyển sang bảng vị thế giữ trong bộ nhớ ứng dụng (không đưa lên đường dẫn).
- Lần nạp gần nhất: `ImportedAt` mới nhất của `sys_Import_Batch`, mọi loại file, kèm loại, ngày chốt, người nạp.
- Cờ dữ liệu: đếm số cặp có ít nhất một cờ và theo từng cờ; hiện một dòng tóm tắt. Ô ma trận có chấm vàng khi có cờ khác "Chưa có dự báo".
- Ma trận: dòng = NL, cột = nhà máy; ô = màu + biểu tượng mức + DOI; ô trống = cặp không theo dõi; NL có mức nặng nhất lên trước (thứ tự nặng → nhẹ: `LEVEL_SEVERITY` trong Domain).

## Vị trí trong kiến trúc
Domain `modules/dashboard/domain/summarizeByLevel.ts`: hàm thuần `summarizeByLevel`, `buildMatrix` (chỉ đếm, sắp kết quả có sẵn). Application: `GetDashboardSummaryService` gọi `GetPositionMatrixService` (cùng `calculatePosition`, cùng phạm vi nhà máy) rồi lọc bằng `matchesPositionFilter` dùng chung với `GET /position` → AC-05.01 đúng theo cấu trúc; cổng `LatestImportReader`. `GetMaterialHistoryService` (C) chưa làm. UI: `src/features/dashboard/` (màn hình cũ `DashboardOverview` đã xóa ở TASK-017, viết mới).

## Liên kết
API: `architecture/api-contract.md` (FEATURE 05). UI: `ui/screens-flows.md`.
