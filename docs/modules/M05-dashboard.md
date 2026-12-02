# M05 — `dashboard` (F05 Bảng điều khiển)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Đã code ngày 26/10/2026 (bước 7)**; `domain/summarizeByLevel.ts` có test đáp án tính tay (`unit/dashboardDomain.test.ts`). Nguồn: đặc tả 5.5. Chỉ đọc, **không tính lại** DOI, mức (G3).

## 1. Story và AC
VIE-01. AC: `AC-VIE-01.1 → .4`. Q-017: không đưa "tỷ lệ hàng bị khóa"; chỉ "Tồn bị khóa: số cặp, tổng kg".

## 2. Flow
UF-09 (điểm vào từ ô mức, ô cặp), UF-11a (thanh dữ liệu cũ, BR-48).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Tổng quan (`GET /dashboard/summary`) | snapshotDate (mặc định mới nhất), factoryId, category, materialGroup (tên tham số giống `GET /position`) | Lấy kết quả của `position` tại C qua `LoadPositionRowsService` (dùng chung với bảng vị thế), lọc Category, Nhóm; `summarizeByLevel` đếm theo mức, dựng ma trận NL × NM, đếm tồn bị khóa (số cặp, tổng kg), cờ dữ liệu (không đếm cờ thông tin), lần nạp gần nhất | 200: số cặp theo 4 mức (+ không nhu cầu), ma trận, tồn bị khóa, cờ, ngày chốt, lần nạp gần nhất; **chưa nạp lần nào: 200 với `hasData = false`** (trạng thái trống); 404 khi chỉ định ngày chưa nạp; 403 ngoài phạm vi; 400 |
| Bấm ô mức, ô cặp | — | Giao diện chuyển sang bảng vị thế với bộ lọc (không gọi API mới) | Bộ lọc giữ NM, Category, Nhóm |

## 4. SP và migration
Dùng lại `usp_Position_LoadSnapshot` (qua module `position`) và `usp_Import_GetLatest` (đã có từ F03b: lần nạp mới nhất của 6 loại file, ngày chốt + thời điểm nạp). **Không có SP mới, không đổi schema.**

## 5. Quyền và phạm vi nhà máy
`dashboard.view` (4 vai trò, Q-010). FACTORY chỉ thấy cột nhà máy của mình (AC-05.03). API ghi không có; gọi ghi với VIEWER → 403.

## 6. Danh sách (GV-08)
Không có danh sách quản lý (ma trận, ô tổng): đặc tả E.2. Bảng vị thế (đích khi bấm ô) theo M04.

## 7. Audit
Không (chỉ đọc).

## 8. Swagger
`GET /dashboard/summary`, tag "Bảng điều khiển".

## 9. Test phải có
Domain: `summarizeByLevel` (chưa có test; đáp án tính tay: tổng các ô mức = số dòng bảng vị thế cùng bộ lọc, AC-VIE-01.3). API: 401, 403 ngoài phạm vi, FACTORY chỉ thấy NM mình. Giao diện: trạng thái trống, ma trận tô màu, cuộn 375px không ngang (ma trận cuộn ngang bên trong khung của nó, trang không cuộn).

## 10. Phụ thuộc
`position` (hàm tính, SP). Không phụ thuộc module khác. `data-freshness` (thanh BR-48) dùng chung ở giao diện.

## Đề xuất ô cặp mở khung chi tiết trên bảng Vị thế (chủ dự án duyệt 15/11/2026)

Đã code 15/11/2026 (`AC-VIE-01.5`; hàm dựng đường dẫn `positionOpenPath` ở `client/src/position/pairLinks.ts`).

- Story, AC: US-VIE-01 `AC-VIE-01.5` (hiện thực đúng `AC-VIE-01.2`; code hiện nay nhảy sang `/position/detail`). Flow: UF-09 (điểm vào từ Bảng điều khiển).
- I-P-O: không thêm API. Ô cặp của ma trận đổi đích sang `/position?snapshotDate=…&open=<factoryId>-<materialId>`; phần mở khung thuộc `AC-POS-01.22` (M04). Trang `/position/detail` giữ nguyên.
- Chỉ giao diện: `client/src/dashboard/DashboardPage.tsx`. SP, quyền, audit: không đổi. Phụ thuộc: làm sau hoặc cùng `AC-POS-01.22`.
- Test phải có: đường dẫn của ô cặp có `open` và `snapshotDate` đúng.

## Đề xuất tab "Ma trận" và thẻ "Lịch NCC giao" (chủ dự án duyệt 16/11/2026)

Đã code (nhánh `feat/ui-dashboard-tab-lich-giao`; `client/src/dashboard/`: `dashboardTab.ts`, `deliverySchedule.ts`, `DeliveryScheduleCard.tsx`; `client/src/delivery-plans/weekLink.ts`). Nguồn: chủ dự án yêu cầu 16/11/2026; thẻ lịch theo khối "Lịch NCC giao" của bản FE (`src/features/dashboard/DeliveryScheduleSection.tsx`, TASK-059 B).

- Story, AC: US-VIE-01 `AC-VIE-01.6` (hai tab "Tổng quan" / "Ma trận", `?tab=matrix`), `.7` (thẻ lịch theo ngày, nút ngày trước / sau / Hôm nay, gom theo NCC, trạng thái chuyến), `.8` (bấm chuyến mở Kế hoạch giao đúng nhà máy và tuần; trang đó đọc `weekStart` từ URL), `.9` (thiếu `delivery-plan.view` thì ẩn thẻ và không gọi API).
- I-P-O: không thêm API. Vào: `GET /dashboard/summary` như hiện có; `GET /delivery-plans?weekStart=…&factoryId=…` hiện có (trả `planned`, `received` theo 7 ngày). Xử lý ở giao diện: gom chuyến của một ngày theo NCC, trạng thái bằng `tripStatus` của `client/src/delivery-plans/planTrips.ts`, "hôm nay" bằng `todayIn(user.timeZone)` như trang Kế hoạch giao; không tính số mới (G3). Ra: không ghi gì.
- Chỉ giao diện: `client/src/dashboard/DashboardPage.tsx` (tách tab bằng `ui/Tabs` như `catalog/CatalogPage.tsx`), thành phần mới cho thẻ lịch trong `client/src/dashboard/`, `client/src/delivery-plans/DeliveryPlanPage.tsx` (đọc `weekStart`), chuỗi i18n. SP, migration, quyền mới, audit: không.
- Test phải có (tên ca chứa mã AC): hàm thuần gom chuyến theo ngày và NCC với đáp án tính tay; đọc `weekStart` hợp lệ và sai; thẻ ẩn và không gọi API khi thiếu quyền; tab ghi và đọc từ URL.

## UI-2: Bảng điều khiển bớt "AI slop" (chủ dự án duyệt 30/11/2026, kế hoạch UI27)

Chỉ giao diện (`client/src/dashboard/`), không đổi API, SP, quyền. Nguồn thiết kế: bản nháp rà soát giao diện (mục Bảng điều khiển trước/sau).
- Story, AC: US-VIE-01 sửa `AC-VIE-01.1`, `.7`, `.10`, `.11` (vòng bỏ, số giữ), `.12`; thêm `.13` (dải tỷ lệ mức `LevelBand.tsx`, thay 5 ô mức và vòng "Cơ cấu mức cặp"), `.14` (lịch trống nói chuyến gần nhất trong tuần, `nearestTripDay`), `.15` (dòng tín hiệu: khóa, cờ, lần nạp).
- G3: % và số cặp lấy từ `levelShares` của server; cột "Ngày hết hàng" của bản nháp chưa làm vì `urgentPairs` không trả ngày hết hàng (thêm trường ở server là việc riêng).
- Test: `unit/dashboardOneScreen.test.ts` (.10, .12, .13, .15), `unit/dashboardTabSchedule.test.ts` (.14, đáp án tính tay).

## 2A: về bố cục trước UI-2 + màu mức 1A (chủ dự án duyệt 02/12/2026)
- Bố cục tab "Tổng quan" về như trước UI-2 (#275): hàng 6 thẻ KPI (5 mức + Tồn bị khóa) → ba cột "Lịch NCC giao" | "Cặp cần xử lý ngay" | "Cơ cấu mức cặp" (vòng tròn, `LevelShareCard.tsx` khôi phục) → dải "Cờ dữ liệu" + "Lần nạp gần nhất". `LevelBand.tsx` và dòng tín hiệu bỏ. Dựng lại, không revert #275: giữ bảng gọn "Cặp cần xử lý ngay", lịch trống nói chuyến gần nhất (AC-VIE-01.14), khung xương, bộ lọc không vạch trái, cache (#289, #290).
- Màu mức tối đa 3 màu (1A): chỉ Nguy cấp đỏ, Cảnh báo vàng; ba mức còn lại ô trung tính, phân biệt bằng `LevelIcon`. Cung vòng dùng `LEVEL_ARC` (`level-mark-*`, ba sắc xám).
- AC sửa: `AC-VIE-01.10` (cột giữa), `.11` (khôi phục vòng), `.12`, `.13` (6 thẻ KPI), `.15` (dải cuối); màu: `AC-ALL-06.10`, `.17`, `AC-POS-01.62` → `.65`. API, SP không đổi.
