# FEATURE-02 — Danh mục và cấu hình
Status: DRAFT
Owner: chủ dự án
Source: handoff mục 2, 4; SQL `dim_*`, `cfg_*`; DEC-16, DEC-17 (08/10/2026)
Ưu tiên: M (xem danh mục, `cfg_System`), S (ngưỡng theo cặp, thuộc tính riêng), C (NL thay thế) · Sprint 3 (dữ liệu danh mục đến từ US-03.2 ở Sprint 1)

## Mục tiêu và phạm vi
Danh mục lấy từ Master Data của ERP và **chỉ đọc** trên web (BR-31). Web quản lý phần ERP không có: tham số tính toán và thuộc tính riêng.
- Trong: xem nhà máy, nguyên liệu, NCC, cặp nhà máy–NL; sửa thuộc tính riêng; sửa `cfg_System`; ghi đè ngưỡng theo cặp.
- Chưa làm: thêm, sửa mã, tên, nhóm trên web (làm trên ERP rồi nạp lại); xóa; BOM; ánh xạ cột Excel.

## Người dùng
ADMIN sửa `cfg_System` và thuộc tính riêng; ADMIN, PLANNER sửa ngưỡng theo cặp; mọi vai trò xem.

## Dữ liệu sửa được trên web
| Đối tượng | Trường sửa được | Kiểm tra |
|---|---|---|
| Nguyên liệu | PIC, DisplayDecimals (0–3) | |
| NCC | LeadTimeDays (0–365) | |
| Cặp nhà máy–NL | IsTracked (bật/tắt theo dõi) | |
| `cfg_System` | StandardMonthDays (20–31), CriticalDays, WarningDays, OverstockDays, OverstockDaysLowUsage, LowUsageKgPerMonth, MinActiveDays, ActualWindowDays, PoLateMonths (1–24, TASK-034), PoAgeReference (SNAPSHOT / TODAY, TASK-034), DeliveryDays (N chung 1–365, mặc định 7), BulkDeliveryKg (hàng xá mỗi lần giao, mặc định 30.000 kg) (TASK-035) | BR-12; BR-19c, BR-36a (các trường PO trễ hạn nhận, lượng giao không thuộc thứ tự ngưỡng) |
| Ngưỡng theo cặp | WarningDays, OverstockDays, SafetyDays (số ngày an toàn, TASK-031), DeliveryDays (N riêng), DeliveryQtyKg (định mức một chuyến) (TASK-035), Note | Ít nhất một trong năm; Warning < Overstock; BR-12a (không xét SafetyDays, DeliveryDays, DeliveryQtyKg); SafetyDays 0–365, 1 chữ số lẻ, trống = `CriticalDays` (BR-35); DeliveryDays 1–365, 1 chữ số lẻ; DeliveryQtyKg kg nguyên > 0 (BR-36a) |
| Nhu cầu tháng sửa tay (TASK-032) | Thêm dòng sửa hoặc "bỏ sửa tay" (không sửa, không xóa dòng cũ); sửa ở khung chi tiết vị thế, tab "Nhu cầu sửa tay" chỉ xem, lịch sử, bỏ | BR-05a, BR-05b; ADMIN, PLANNER |

Tab "Nhu cầu sửa tay" (TASK-032, `src/features/demand-override/DemandOverrideTab.tsx`): mỗi (cặp, tháng) có sửa tay một dòng = lần sửa mới nhất (kể cả "Đã bỏ"), lọc NM, NL, tháng; bấm dòng → lịch sử mới nhất trước; ô "Forecast mới nhất" tô vàng khi version lập sau ngày áp dụng, ADMIN, PLANNER bấm → "Dùng Forecast mới làm số chính để tính?"; nút "Bỏ sửa tay" cho tháng còn sửa được.

Trường lấy từ Master (chỉ xem): mã, tên, Region, PlantType, mã kho; Category, Nhóm (Premix/Ngoài premix), quy cách, Bao (kg), loại hàng; Vendor Group, quốc gia (BR-32, DM-06 → DM-09).

## Quy tắc và quyền
BR-02, BR-10, BR-12, BR-12a, BR-21, BR-31, BR-32. Quyền: `domain/roles-permissions.md`.

## Lỗi và trường hợp biên
- Sửa `cfg_System` vi phạm thứ tự ngưỡng: 400, giữ giá trị cũ.
- Nạp lại Master không ghi đè thuộc tính riêng đã sửa trên web.
- Tắt theo dõi một cặp: cặp đó không xuất hiện trên bảng vị thế, dữ liệu nạp vẫn giữ.

## Acceptance Criteria
- AC-02.01: Không có API nào cho phép đổi mã, tên, Category, Nhóm của nguyên liệu.
- AC-02.02: Sửa `cfg_System` với Warning ≤ Critical → 400, `cfg_System` không đổi.
- AC-02.03: Lưu `cfg_System` hợp lệ → ghi người sửa và thời điểm.
- AC-02.04: Đặt ngưỡng ghi đè Overstock = 60 cho một cặp → bảng vị thế cặp đó dùng 60; xóa ghi đè → quay về mặc định.
- AC-02.05: Sửa PIC rồi nạp lại Master → PIC giữ nguyên.
- AC-02.06: Người không phải ADMIN sửa `cfg_System` → 403.

## Quyết định khi làm TASK-022 (chủ dự án, 10/10/2026)
- BR-12a chốt theo **ngưỡng hiệu lực**: Critical chung < Warning hiệu lực < Overstock hiệu lực, ô trống lấy mặc định.
- BR-12b: sửa `cfg_System` làm ghi đè sai thứ tự → chặn, liệt kê cặp.

## Vị trí trong kiến trúc
Domain: `SystemConfig.validate()`, hàm thuần `resolveThresholds(config, override, monthlyUsageKg)` (nơi duy nhất quyết định ngưỡng hiệu lực; FEATURE-04 gọi). Application: use case xem danh mục, sửa thuộc tính riêng, sửa cấu hình. UI: `src/features/master-data/` viết mới (các tab cũ đã xóa ở TASK-017): Nhà máy, Nguyên liệu, NCC, Cặp theo dõi, Ngưỡng theo cặp, Cấu hình chung. Domain mới (TASK-022): `systemConfigRules.ts` (`checkSystemConfig`), `thresholdRules.ts` (`checkThresholdOverride`, `findThresholdConflicts`), `catalogRules.ts`. TASK-031: `checkThresholdOverride(config, o, safetyDays)` — dòng chỉ có số ngày an toàn hợp lệ, không bị BR-12b chặn; `resolveSafetyDays` (BR-35) ở `thresholds.ts`.

## Liên kết
API: `architecture/api-contract.md` (FEATURE 02; đã đổi sang PUT thuộc tính riêng và thêm `/factory-materials`, 08/10/2026; mỗi endpoint một service). Dữ liệu: DM-06 → DM-09.

## Câu hỏi chưa chốt
Q-009 (thay thế), Q-011.
