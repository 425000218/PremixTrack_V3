# M07 — `delivery-plan` (F07 Kế hoạch giao, nút "Đề xuất")

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Trạng thái code (27/10/2026, bước 10, F07):** đã có lưới tuần: `GET /delivery-plans`, `GET /delivery-plans/po-options`, `PUT /delivery-plans`, 3 SP, giao diện `/delivery-plans`; domain ở `delivery-plan/domain/planRules.ts`, `reconcile.ts` (hàm `suggestDeliveries` nằm ở `position/domain/suggestDeliveries.ts` vì `projectStock` dùng chung). **Chưa làm: F04c** (`GET /delivery-plans/suggestions`, nút "Đề xuất", AC-SUP-05.1 → .3, dự phóng 28 ngày; bước 13). Nguồn: đặc tả 5.7, 6.7. Đề xuất dùng chung hàm tính một cặp và dựng "hàng về tầng 1" với dự phóng (G3).

## 1. Story và AC
F07 (bước 10): SUP-06, LOC-01, VIE-03 (phần kế hoạch). AC: `AC-SUP-06.1 → .3`, `AC-LOC-01.1 → .5`, `AC-VIE-03.1, .2`. F04c (bước 13, chưa làm): `AC-SUP-05.1 → .3` (xem Q-024: gói này và USER-STORIES gom F04c chung với F07).

## 2. Flow
UF-03 (đặc tả 6.7).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Xem lưới tuần (`GET /delivery-plans`) | week (Thứ 2), factoryId, materialId, supplierId, search | `usp_DeliveryPlan_GetWeek`; đối chiếu BR-26b (đã nhận theo ngày nhận thực tế, còn thiếu) | 200 (tấn, tối đa 3 số lẻ); 400 tuần không bắt đầu Thứ 2; 403 ngoài phạm vi |
| Danh sách PO còn lại của cặp (`GET /delivery-plans/po-options`) | factoryId, materialId | `usp_DeliveryPlan_PoOptions`, xếp FIFO theo ngày tạo | 200; 403 |
| Lưu cả lưới (`PUT /delivery-plans`) | `weekStart`, `factoryId?`, `materialId?` (phạm vi lưu), `lines[]`: factoryId, materialId, supplierId, poNumber?, note?, `planned[7]` (tấn > 0, ≤ 3 số lẻ, ô trống `null`), `lastUpdatedAt` (mốc của GET) | BR-26, BR-26c, BR-33; trùng khóa khi có PO → 409; cảnh báo vượt PO còn lại (BR-26d) vẫn lưu; `usp_DeliveryPlan_SaveWeek` (TVP, **một transaction**) | 200 `{weekStart, lastUpdatedAt, changedCells, warnings[]}`; 400/409 (trùng PO cùng ngày, hoặc mốc lệch "Lưới đã được người khác lưu, tải lại") và **không ghi dòng nào**; 403 (thiếu `delivery-plan.edit` hoặc ngoài phạm vi). Gửi TOÀN BỘ dòng của phạm vi lưu: dòng cũ không còn trong lưới bị xóa |
| Đề xuất lịch giao, **F04c, chưa làm (bước 13)** `PROPOSED` (`GET /delivery-plans/suggestions`) | week, factoryId, materialId | C = ngày chốt mới nhất; E = max(C+1, hôm nay), H = Chủ nhật; BR-36, BR-36a, BR-36b, BR-36c; **chỉ đọc**, làm tròn tấn 3 số lẻ ở server | 200: lần giao trong tuần, giải thích, thiếu nguồn theo cặp, số lần giao trước tuần; 400 tuần sai; "Tuần đã qua" hoặc "chưa có ngày chốt" (không điền gì); 403 |

## 4. SP và migration
Đã có (bước 10, `database/procedures/delivery-plan/`, kiểu TVP `_types/DeliveryPlanChangeList.sql`; chủ dự án đã chạy, `test:db` PASS 190/190 ngày 27/10/2026): `usp_DeliveryPlan_GetWeek` (3 tập: mốc `LastUpdatedAt`, dòng kế hoạch, phiếu nhận), `usp_DeliveryPlan_SaveWeek` (TVP I/U/D, nhật ký BR-53, trả mốc mới và tổng theo PO), `usp_DeliveryPlan_PoOptions`. Nút "Đề xuất" dùng lại `usp_Position_LoadSnapshot`, không ghi. **Q-003 đã chốt (b) ngày 27/10/2026 (chủ dự án):** `GET /delivery-plans` trả kèm `lastUpdatedAt` = `MAX(UpdatedAt)` của tuần theo phạm vi lưới; `PUT /delivery-plans` gửi lại giá trị đó; `usp_DeliveryPlan_SaveWeek` so lại trong transaction có `UPDLOCK`, lệch thì `THROW 50409` và giao diện báo "Lưới đã được người khác lưu, tải lại" (409, không ghi dòng nào). Migration: không đổi schema, `UpdatedAt` đã có.

## 5. Quyền và phạm vi nhà máy
`delivery-plan.view` (4 vai trò; FACTORY nhà máy gán); `delivery-plan.edit` (PLANNER mọi nhà máy; FACTORY nhà máy gán) sau bước 5a; ADMIN bỏ. Sửa BR-26c "sửa: PLANNER, FACTORY (nhà máy được gán)" ở bước 5a.

## 6. Danh sách (GV-08)
Lưới tuần là màn hình nhập liệu: có lọc nhà máy, NL, NCC, tìm; **không phân trang** (chủ dự án chốt phương án (a) ngày 27/10/2026, Q-023 `CONFIRMED`). Lý do: nút Lưu gửi cả lưới trong một transaction và dòng không còn trong lưới bị xóa, nên cắt trang buộc lưu theo trang (dễ mất dòng, mốc `lastUpdatedAt` theo trang). Lọc NM, NL, NCC và tìm chỉ là lọc hiển thị; khi đang lọc NCC hoặc tìm thì giao diện tắt nút Lưu (lưới lọc không đủ dòng của phạm vi lưu). Chờ giảng viên xác nhận.

## 7. Audit
Lưu lưới: **tóm tắt** (số ô đổi, tổng cũ → mới theo kg) vì `Detail` ≤ 1000 ký tự (Q7). Người tạo dòng ở `CreatedBy`.

## 8. Swagger
`GET /delivery-plans`, `/delivery-plans/po-options`, `PUT /delivery-plans` (đã có, nhóm "Kế hoạch giao"); `GET /delivery-plans/suggestions` (dự kiến, F04c).

## 9. Test phải có
**Đã có (bước 10):** `unit/deliveryPlanRules.test.ts` (gồm BR-26d), `e2e/delivery-plan.e2e.test.ts`, `unit/deliveryPlanSqlContract.test.ts`, `db/deliveryPlan.db.test.ts`; đối chiếu ở `TRUY-VET-AC.md`. Còn lại cho F04c: `suggestDeliveries`, `suggestDeliveriesExpected` và năm ví dụ BR-36c. Danh sách ban đầu: BR-26d (cảnh báo vượt PO), năm ví dụ BR-36c (mục 15 đặc tả). API: lưu rồi tải lại giống hệt (AC-07.01), FACTORY nhà máy khác 403, VIEWER 403, lỗi một dòng không ghi gì. CSDL: `SaveWeek` hoàn tác khi lỗi một dòng. Nháp không lưu không đổi CSDL.

## 10. Phụ thuộc
`import` (PO, phiếu nhận), `position` (hàm tính, SP). Cung cấp "thiếu nguồn" cho M08 (F08b).
