# FEATURE-04 — Vị thế tồn kho và cảnh báo
Status: DRAFT
Owner: chủ dự án
Source: M03 (tính tồn khả dụng, số ngày tồn kho, ngày hết hàng, cảnh báo bốn mức); handoff mục 5
Ưu tiên: M (lõi của đề tài) · Sprint 1 (bản 1), Sprint 2 (bản 2)

## Mục tiêu và phạm vi
Với mỗi cặp (nhà máy, NL) tại ngày chốt C: tính tồn khả dụng, tiêu hao/ngày, DOI, ngày hết hàng, mức cảnh báo. Công thức ở **một nơi** (DEC-04, chờ Q-010), khớp đáp án tính tay.
- Bản 1 (Sprint 1): SOH, dự báo, tiêu hao, mức cảnh báo (BR-03 khi chưa có chặn, BR-05 → BR-12, BR-14).
- Bản 2 (Sprint 2): thêm chặn tồn (BR-04), hàng đang đi đường (BR-20), PO pending, phiếu nhận sau ngày chốt (BR-16), số ngày được bảo vệ (BR-16a).
- Dự phóng tồn 28 ngày, hai tầng hàng về, các mốc (BR-34, BR-34a, BR-35; TASK-031, Sprint 4): chỉ hiển thị, không đổi cách xếp mức.
- Nhu cầu tháng sửa tay theo cặp (BR-05a, BR-05b; TASK-032, Sprint 4): thay dự báo khi tính BR-05.
- Chưa làm: dự báo tương lai, mô phỏng kịch bản, tối ưu mua.

## Thay đổi theo nguồn 5 file ERP (DEC-10, 08/10/2026)
- Tiêu hao thực tế lấy từ Wip Issue của Inventory Movement; ngày chạy máy tính từ số phát sinh từng ngày (BR-06, BR-15a). Domain có hàm thuần `position/domain/dailyMovement.ts` (TASK-008): trả số phát sinh và `basis` (`DIFF` = hiệu với ngày chốt trước cùng tháng; `MTD` = không có ngày chốt trước cùng tháng, lấy nguyên MTD — cách dùng khi thiếu ngày chốt: Q-017).
- SOH = 0 khi cặp có trong Plant Items mà On Hand không có dòng (BR-15c). Chỉ tính các cặp đang bật theo dõi.
- PO pending: một số `poPendingKg` ("PO chưa giao") gộp PO và PAG, cộng vào số ngày được bảo vệ (BR-19b, sửa 10/10/2026). Ngày trên dòng PO là **ngày tạo PO**; dòng tạo từ `PoLateMonths` tháng trở lên (mặc định 3) mà còn lại > 0 → cờ `PO_LATE_RECEIPT` "PO trễ hạn nhận: x tháng y ngày" (BR-19c, TASK-034).
- Forecast: nhu cầu tháng, nhiều version mỗi tháng (BR-15b); dùng version mới nhất có ngày lập ≤ C (BR-14). Bản 1 (trước khi có bộ nạp Forecast) tính với tiêu hao thực tế, gắn cờ "thiếu dự báo" `PROPOSED`; bản 2 dùng đủ BR-08.
- Lọc theo Category và Nhóm (BR-32) thay cho `rmGroup`.

## Người dùng
Mọi vai trò xem; FACTORY chỉ nhà máy được gán.

## Đầu vào
| Tham số | Bắt buộc | Mặc định |
|---|---|---|
| snapshotDate | Không | Ngày chốt mới nhất đã nạp |
| factoryId, category, materialGroup, level | Không | Tất cả (trong phạm vi) |

## Đại lượng trả về
| Đại lượng | Định nghĩa |
|---|---|
| sohKg | SOH tại (C, NM, NL); không có dòng → 0 và cờ thiếu dữ liệu |
| blockedKg, availableKg | BR-03, BR-04, BR-04a |
| forecastMonthKg, forecastVersionDate | BR-14 (số của file và ngày lập version đang dùng, kể cả khi có số sửa tay); không có dự báo và không có số sửa tay → cờ thiếu dự báo |
| demandOverrideKg, demandMonthKg | Số sửa tay áp dụng tại C (BR-05a, BR-05b; null khi không có) và nhu cầu tháng dùng để tính = số sửa tay, không có thì dự báo (TASK-032). Có số sửa tay → cờ `DEMAND_OVERRIDE`; version Forecast đang dùng lập sau ngày áp dụng → thêm `FORECAST_NEWER_THAN_OVERRIDE` |
| stdDailyKg | BR-05 trên `demandMonthKg` |
| mtdUsageKg, activeDays, actualDailyKg | BR-06, BR-07 (tháng này dưới `MinActiveDays` ngày chạy máy → max với nhịp tháng trước, cờ `PREV_MONTH_USAGE`; BR-06b là trường hợp riêng), BR-07 |
| dailyKg | BR-08 |
| doi, stockoutDate | BR-09 (DOI làm tròn 1 chữ số khi hiển thị; null khi NO_DEMAND) |
| level, thresholds | BR-10, BR-11, BR-12 (qua `resolveThresholds` của FEATURE-02) |
| inTransitKg | BR-20 |
| poPendingKg | Tổng `RemainingQtyKg` của PO Pending **đúng bản ngày chốt C** (chủ dự án chốt 09/10/2026), không phân biệt `DocType` (BR-19b, TASK-024); chưa nạp PO Pending của C → 0 và cờ `MISSING_PO_PENDING`; có dòng trễ hạn → cờ `PO_OVERDUE` (BR-19c) |
| receivedAfterKg, coverDoi | Phiếu nhận có ngày nhận sau C: chỉ hiển thị (BR-16). `coverDoi` = (tồn khả dụng + đi đường + PO + PAG) ÷ tiêu hao/ngày, chỉ hiển thị (BR-16a). `coverStockoutDate` = C + phần nguyên `coverDoi` chưa làm tròn, cùng quy tắc `stockoutDate` (AC-POS-01.75) |
| dataWarnings | Danh sách cờ: thiếu SOH, thiếu dự báo, chặn lớn hơn tồn |

Thứ tự xếp mức: NO_DEMAND → (tồn 0 có nhu cầu → CRITICAL) → CRITICAL → WARNING → OVERSTOCK → BALANCED. Mức tính theo `availableKg` tại C, không theo `coverDoi` `PROPOSED`.

## Luồng thành công
1. Người dùng mở bảng vị thế, chọn ngày chốt và bộ lọc.
2. Use case lấy dữ liệu thô của C cho các cặp trong phạm vi (một vài truy vấn, mỗi truy vấn một loại dữ liệu).
3. Gọi `calculatePosition` cho từng cặp → trả danh sách.
4. Bấm một dòng → xem chi tiết từng thành phần và ngưỡng đang áp dụng.

## Quy tắc và quyền
BR-03 → BR-16a, BR-20, BR-20a. Phạm vi nhà máy: `domain/roles-permissions.md`.

## Lỗi và trường hợp biên (mỗi mục cần một test)
Không nhu cầu; tồn 0 có nhu cầu; dự báo 0 nhưng có tiêu hao; dưới 3 ngày chạy máy; ngày 1 của tháng; chặn lớn hơn tồn; NL dùng ít (ngưỡng 90); ghi đè ngưỡng; TO Created không tính đang đi đường; TO Shipped tính; PO nhận một phần; ngày chốt chưa nạp → 404.

## Acceptance Criteria
- AC-04.01: Với bộ đáp án tính tay (8–10 cặp, `tests/fixtures/`), mọi đại lượng khớp đến 0,01 kg và 0,1 ngày.
- AC-04.02: API trả đúng một dòng cho mỗi cặp đang theo dõi của bộ mẫu (bộ mock: 6 NM, 72 cặp trong Plant Items → 72 dòng; chủ dự án xác nhận 09/10/2026) với người dùng ADMIN.
- AC-04.03: Người FACTORY chỉ nhận dòng của nhà máy được gán.
- AC-04.04: Đổi `CriticalDays` trong `cfg_System` → mức cảnh báo đổi theo, không cần sửa code.
- AC-04.05: Mỗi trường hợp biên ở mục trên có unit test qua.
- AC-04.06: Không có chỗ nào khác trong code (SQL, frontend) tính lại DOI hoặc mức cảnh báo.

## Dự phóng tồn 28 ngày (TASK-031, 11/10/2026)
- Domain `position/domain/projectStock.ts` (hàm thuần, nơi duy nhất tính; `PROJECTION_DAYS = 28`): tồn cuối ngày t = C+1 … C+28 cho hai tầng (BR-34), lượng về theo nguồn, trạng thái ô (`OK`, `BELOW_SAFETY`, `NEGATIVE`), các mốc (BR-34a). d = tiêu hao/ngày **chưa làm tròn** của `calculatePosition` (`dailyKgExact`, cùng số đã chia ra DOI). NO_DEMAND → không dự phóng.
- Tồn tính `A + về cộng dồn − t·d` rồi làm tròn 6 chữ số trước khi so mốc, để không lệch một ngày ở biên do dấu phẩy động.
- **Tầng 2 theo đề xuất (TASK-035, BR-34, BR-36, BR-36a):** tầng 1 + các lần giao do `position/domain/suggestDeliveries.ts` đề xuất với E = C+1, H = C+28 (không phụ thuộc hôm nay). Nguồn: PO còn lại bản C, FIFO theo ngày tạo, đã trừ kế hoạch sau C của chính PO đó (kể cả sau C+28), rồi kế hoạch không PO vào PO cùng NCC theo FIFO (BR-36c, TASK-036). Lượng một chuyến `resolveDeliveryUnit` (`master-data/domain/thresholds.ts`): định mức cặp → d × N riêng → hàng xá 30 tấn → d × N chung, làm tròn lên bao / 1 tấn. Thiếu PO → `tier2.sourceShortage`. Ngày dự phóng có `suggestedKg` (trước TASK-035 là `poKg`: PO dồn theo ngày trên PO, tối thiểu C+1). Khung chi tiết hiện lượng một chuyến, cột "Đề xuất về" (rê chuột xem giải thích, ⚠ khi giao trễ so với mốc) và dòng thiếu nguồn.
- Số ngày an toàn: `resolveSafetyDays` (`master-data/domain/thresholds.ts`, BR-35) → `{ safetyDays, source: PAIR | DEFAULT }`.
- NCC cho lead time: dòng PO Pending gần nhất của cặp (cùng thứ tự với gợi ý mua TASK-029: ngày chốt mới nhất, ngày giao muộn nhất, số PO), **giới hạn bản ≤ C** để xem ngày chốt cũ không dùng dữ liệu sau C. Không có dòng PO → `NO_SUPPLIER`; NCC chưa có lead time → `NO_LEAD_TIME`; không chạm mức trong 28 ngày → `BEYOND_HORIZON`.
- `application/positionProjection.ts` (`buildProjection`) dùng chung cho `GET /position` (`needByDate` tầng 1, `orderByDate` tầng 2) và `GET /position/detail` (`projection`). Repository thêm hai truy vấn cho cả ngày chốt (kế hoạch giao sau C; NCC gần nhất kèm lead time), không truy vấn theo cặp.
- `stockoutDate` lấy phần nguyên DOI theo cùng quy ước 12 chữ số có nghĩa như `round` (vd 1.250 ÷ (5.000/28) máy tính ra 6,999… → 7), để khớp dự phóng (AC-T31.02). Mức cảnh báo (BR-10) và gợi ý mua (BR-25) cũng so trên DOI đã gom theo cùng quy ước (BR-09a, hàm `cleanDoi`; sửa 04/12/2026, Q-135).
- **Giới hạn:** (1) kế hoạch giao lấy theo dữ liệu đang lưu (bảng không lưu lịch sử), còn PO lấy đúng bản C, nên xem ngày chốt cũ có thể lệch; (2) ~~kế hoạch không PO không trừ vào PO nào~~ — bỏ ở TASK-036: trừ vào PO cùng NCC (BR-36c); phần vượt tổng PO cùng NCC vẫn không trừ sang NCC khác; (3) mọi ngày dùng cùng d của C (không đổi theo dự báo tháng sau).
- Giao diện: khung chi tiết có mục "Dự phóng tồn 28 ngày" (`src/features/position/ProjectionSection.tsx`); bảng vị thế có nhóm cột "Dự phóng" (tắt ở mẫu Gọn, bật ở Đầy đủ).

## Nhu cầu tháng sửa tay (TASK-032, 11/10/2026)
- Domain `position/domain/demandOverride.ts`: `pickDemandOverride(rows, C)` (BR-05b, dòng áp dụng tại C hoặc null), `latestOverride` (dòng mới nhất của cặp, tháng), `isForecastNewer` (một nơi cho cờ và ô tô nổi ở tab). `calculatePosition` nhận `demandOverride`, `forecastVersionDate`; nhu cầu tháng = số sửa tay ?? dự báo, dùng cho BR-05 và cơ sở "dùng ít" (Q-011). Tiêu hao vẫn max với thực tế (BR-08).
- Repository: một truy vấn cho cả ngày chốt (dòng của tháng C có ngày áp dụng ≤ C, kèm người sửa); truy vấn dự báo lấy thêm `VersionDate`. `toPositionRow` chọn dòng → mọi màn hình dùng vị thế (bảng, bảng điều khiển, gợi ý mua, dự phóng) đổi theo mà không sửa module đó.
- `GET /position/detail`: `position.demandOverride` (người sửa, lý do, giờ UTC). Ghi, xem lịch sử: module `demand-override` (api-contract).
- Giao diện: mục "Nhu cầu tháng" trong khung chi tiết (`src/features/demand-override/DemandSection.tsx`), ✎ ở ô Dự báo của bảng vị thế, tab "Nhu cầu sửa tay" (FEATURE-02).

## Nhịp tháng trước khi thiếu số tháng này (TASK-025, 10/10/2026)
- Repository đọc Wip Issue MTD từ ngày 1 tháng trước đến C; `actualUsage` trả thêm `previousMonth` (MTD cuối tháng trước, số ngày chạy máy tháng trước).
- `calculatePosition`: không dự báo và tiêu hao thực tế tháng này = 0 → dùng nhịp tháng trước, cờ `PREV_MONTH_USAGE` (BR-06b; từ 10/10/2026 mở rộng thành BR-07, Q-025). Sửa khoảng trống G1 (`quality/danh-muc-su-co.md`).

## PO trễ hạn nhận (TASK-034, 12/10/2026)
- Domain `position/domain/poAge.ts` (hàm thuần): `poAge(ngày tạo, mốc)` → `{ months, days }` (tháng dương lịch đủ, cộng tháng kẹp về ngày cuối tháng đích như `EDATE`, rồi số ngày lẻ; ngày tạo sau mốc → null), `poAgeRefDate` (mốc theo `cfg_System.PoAgeReference`: SNAPSHOT → C, TODAY → hôm nay), `isPoLateReceipt`, `oldestLateAge`.
- `calculatePosition` nhận thêm `today` (hôm nay theo `todayIn`, route truyền vào; DEC-19); trả `poLateAge` (tuổi dòng trễ cũ nhất) và cờ `PO_LATE_RECEIPT` (thay `PO_OVERDUE`). Mức, DOI, dự phóng không đổi (AC-T34.07).
- Dòng PO trong module vị thế đổi tên trường `deliveryDate` → `createdDate`. `GetPositionDetailService` gắn `age`, `lateReceipt` cho từng dòng bằng cùng hàm, trả `poAgeBasis { reference, refDate, lateMonths }`; dòng PO xếp ngày tạo tăng dần (FIFO), không ghi ngày cuối.
- Giao diện: cờ trên bảng vị thế hiện kèm tuổi (`warningText`); khung chi tiết cột "Ngày tạo PO", "Tuổi", tô đỏ dòng trễ, ghi chú đầu mục theo dòng cũ nhất, dòng ghi mốc tính tuổi dưới bảng PO.

## Gộp PO/PAG, PO trễ hạn (TASK-024, 10/10/2026)
- `SupplyAtC.purchaseOrders`: từng dòng PO Pending bản C (còn lại, ngày giao); `calculatePosition` tính tổng `poPendingKg` và cờ `PO_OVERDUE` bằng hàm thuần `isPoOverdue` (BR-19c); `GetPositionDetailService` gắn `overdue` cho từng dòng bằng cùng hàm. **Đã thay ở TASK-034** (mục trên).
- Bỏ `pagPendingKg` khỏi kết quả, API, giao diện; khung chi tiết bỏ cột "Loại", ẩn dòng 0 kg, tô đỏ dòng trễ hạn.
- Nạp PO Pending không còn cảnh báo `PO_DOCTYPE_MISMATCH`; cột `DocType` vẫn ghi (không đổi schema).

## Bản 2 đã làm (TASK-019, 09/10/2026)
- `calculatePosition` nhận `supply` (chặn, đi đường, PO, PAG, phiếu nhận sau C); khả dụng = max(0, SOH − chặn) (BR-04a, cờ `BLOCKED_EXCEEDS_SOH`); mức vẫn xét theo khả dụng tại C.
- Repository: chặn hiệu lực tại C (BR-04), TO đến nhà máy khác Created, xuất ≤ C, chưa nhận hoặc nhận sau C (BR-20), PO Pending bản C, phiếu nhận sau C — mỗi loại một truy vấn tổng theo cặp.
- `GET /position/detail` (`GetPositionDetailService`): cùng hàm dựng dòng với `GET /position` (`application/positionRow.ts`), kèm từng dòng PO/PAG, TO, chặn, phiếu nhận sau C.
- Giao diện: cột Khả dụng, Đi đường, PO, PAG, Ngày được bảo vệ; bấm dòng mở khung chi tiết.

## Bản 1 đã làm (TASK-006, 08/10/2026)
- Domain: `master-data/domain/thresholds.ts` (`resolveThresholds`), `position/domain/actualUsage.ts` (MTD và số ngày chạy máy, dùng `dailyMovement`), `position/domain/calculatePosition.ts` (nơi duy nhất tính).
- Hành vi tạm, đổi khi chốt câu hỏi: BR-07 **đã áp dụng** từ 10/10/2026 (Q-025: max với nhịp tháng trước, vẫn gắn cờ `FEW_ACTIVE_DAYS` khi 1–2 ngày); thiếu ngày chốt (Chủ nhật, ngày lễ) thì phần chênh gộp vào ngày có file kế tiếp, ngày chốt đầu tiên có dữ liệu trong tháng tính một ngày (Q-017 **đã chốt** phương án a, 10/10/2026); "dùng ít" xét theo dự báo tháng, không có thì tiêu hao thực tế × `StandardMonthDays` (Q-011); ghi đè Overstock của cặp thắng ngưỡng "dùng ít"; ngày hết hàng = C + phần nguyên DOI.
- Hệ quả của Q-017 tạm trên bộ mock bắt đầu từ ngày 04/10: MTD ngày 04/10 gộp 4 ngày nhưng tính 1 ngày chạy máy, nên tiêu hao thực tế/ngày đang cao hơn thực tế đến khi nạp đủ bộ 36 ngày (TASK-012).

## Vị trí trong kiến trúc
Domain: `PositionInput`, `PositionResult`, `AlertLevel`, `calculatePosition`, `suggestPurchaseQty` (BR-25, dùng ở FEATURE-08). Application: `GetPositionMatrix`, `GetPositionDetail`; cổng `PositionDataRepository.loadSnapshot(snapshotDate, factoryIds)`. Infrastructure: repository MSSQL. UI: sửa `PositionMatrixView.tsx` cũ (tự gọi API nên dễ nối nhất); bỏ phần gọi AI và `src/utils/calculationEngine.ts`.

## Liên kết
API: `architecture/api-contract.md` mục 3 (mẫu phản hồi). Dữ liệu: toàn bộ bảng `fact_*`, `cfg_*`.

## Câu hỏi chưa chốt
Q-011. (Q-010 đã chốt: DEC-04; Q-006, Q-017, Q-025 đã chốt 10/10/2026.)
