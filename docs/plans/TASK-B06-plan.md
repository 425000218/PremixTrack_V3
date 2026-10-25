# TASK-B06 — "Dữ liệu cũ" (BR-48)

Nhánh `feat/b06-du-lieu-cu`, PR vào `dev`. Việc B trong danh sách bàn giao 25/10/2026.

## 1. Mục tiêu và nguồn
Khi hôm nay − ngày chốt mới nhất đã nạp > `cfg_System.StaleDataDays` (mặc định 2) thì hiện thanh cảnh báo kèm ngày chốt đang có. Chỉ hiển thị, không đổi mức tồn kho (BR-10).
Nguồn: BR-48 (`docs/domain/business-rules.md`), Q-014 (CONFIRMED, N = 2), đặc tả 7.2b và 8.5, `docs/features/FEATURE-05-dashboard.md`.

## 2. Phản biện về phạm vi
BR-48 ghi thanh cảnh báo nằm trên **Bảng điều khiển và bảng Vị thế**, nhưng V3 chưa có hai màn hình này (kế hoạch: bước 7 và 12). Làm riêng BR-48 bây giờ nghĩa là chuẩn bị phần dùng chung:
- SP, domain, API chỉ đọc: dùng được ngay cho cả hai màn hình sau này.
- Component `StaleDataBanner` dùng lại được, đặt tạm ở Trang chủ (trang tạm của bước 1, Bảng điều khiển sẽ thay) để thấy được và kiểm tay. Khi có hai màn hình kia, chỉ việc gắn component, không đổi API.
Không làm: màn hình sửa `StaleDataDays` (cần màn hình Cấu hình hệ thống, ngoài phạm vi), thanh trên màn hình TO (đặc tả chỉ nêu hai màn hình trên).

## 3. Quyết định
| # | Quyết định | Lý do |
|---|---|---|
| D1 | Ngày chốt mới nhất = ngày lớn nhất của lần nạp bộ 5 file (ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER); Master và Forecast không tính | Cùng BR-38 và `usp_Transfer_List` |
| D2 | Chưa có lần nạp nào → `hasData = false`, `isStale = false`, không báo | FEATURE-05 đã có trạng thái trống hướng dẫn nạp file; BR-48 không nói gì về trường hợp này |
| D3 | Ngày chốt ở tương lai (âm) → không báo | Điều kiện BR-48 là "lớn hơn N"; ngày chốt tương lai không phải dữ liệu cũ |
| D4 | Ngưỡng đúng bằng N chưa báo (lớn hơn N mới báo) | Đúng chữ BR-48: `> StaleDataDays` |
| D5 | Quyền: `dashboard.view` hoặc `position.view`; không lọc theo nhà máy | Ngày chốt là của cả hệ thống; hai màn hình hiển thị thanh này |
| D6 | "Hôm nay" lấy từ `AppClock` (APP_TIMEZONE) ở Service; SP không so ngày (G3, G9) | Quy tắc dự án |

## 4. Thiết kế
- `database/procedures/data-freshness/usp_DataFreshness_Get.sql`: trả một dòng `LatestSnapshotDate`, `StaleDataDays`. Chỉ đọc, `BEGIN TRY … THROW`.
- `server/src/modules/data-freshness/`: `domain/dataFreshness.ts` (hàm thuần `evaluateDataFreshness`, dùng lại `daysBetween` của TO), `ports.ts`, `repositories/`, `services/get-data-freshness.service.ts`, `controllers/`, `dto/`, `data-freshness.module.ts`; đăng ký ở `app.module.ts`.
- API: `GET /api/v1/data-freshness` → `{ today, latestSnapshotDate, staleDataDays, hasData, ageDays, isStale }`.
- Client: `client/src/data-freshness/` (`dataFreshnessApi.ts`, `StaleDataBanner.tsx`), lớp `ALERT_WARN`, gắn ở `HomePage`.

## 5. Tiêu chí hoàn thành (Given-When-Then)
- AC-48.01: Cho `StaleDataDays = 2`, hôm nay 25/10, ngày chốt 22/10 (chênh 3) → `isStale = true`; ngày chốt 23/10 (chênh 2) → `false`.
- AC-48.02: Cho chưa có lần nạp → `hasData = false`, không báo.
- AC-48.03: Không đăng nhập → 401; thiếu cả `dashboard.view` và `position.view` → 403; ADMIN, PLANNER, FACTORY, VIEWER → 200.
- AC-48.04: Thanh hiện ngày chốt (dd/MM/yyyy), số ngày chênh và ngưỡng; dữ liệu mới thì không hiện gì; lỗi gọi API không làm hỏng trang.
- AC-48.05: SP chỉ tính ngày chốt trong bộ 5 file, không tính Master (`test:db`).

## 6. Kiểm tra
Test thuần bằng đáp án tính tay (gồm cuối tháng, năm nhuận, cuối năm, ngưỡng biên); e2e HTTP (401, 403, 200, nội dung); `test:db` cho SP; kiểm tay trên trình duyệt với dữ liệu demo (chỉnh ngày chốt để thấy thanh).
