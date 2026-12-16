# TASK-lien-ket-hai-chieu — Đi hai chiều giữa chi tiết cặp và Kế hoạch giao, Điều chuyển

Lập ngày 16/12/2026. **Trạng thái: chủ dự án duyệt 16/12/2026, chưa code.** AC nằm ở `docs/chuyen-giao/USER-STORIES.md`, US-POS-01: `AC-POS-01.107 → .116` (không chép lại ở đây).

## 1. Mục tiêu và phạm vi

Ở chi tiết cặp, người lập kế hoạch thấy một cú nhảy tồn trên biểu đồ dự phóng hoặc một số TO, nhưng phải tự sang Kế hoạch giao hay Điều chuyển, tự tìm đúng tuần, đúng TO, rồi tự mở lại cặp. Task này nối hai chiều:

- **Đi:** bấm ngày có lịch giao trên biểu đồ, hoặc liên kết "Lịch giao" trong bảng dự phóng → Kế hoạch giao lọc theo cặp, đúng tuần. Bấm số TO → Danh sách TO đã tìm sẵn số TO đó.
- **Về:** nút "← Quay lại Vị thế · <nhà máy> · <NL>" ở cả hai trang → chi tiết cặp mở lại, cuộn tới đúng mục đã bấm đi.

**Không làm:** không đổi API, SP, CSDL, mã quyền, công thức; không thêm thư viện; không thêm liên kết ở dòng PO (dòng PO không có ngày giao, đã có nút "+ Lịch giao"); không giữ ngữ cảnh trong bộ nhớ (chỉ URL).

## 2. Thiết kế

| Phần | Cách làm | Mẫu có sẵn |
|---|---|---|
| Đường đi Kế hoạch giao | Hàm thuần mới trong `client/src/position/pairLinks.ts`: `factoryId`, `materialId`, `weekStart = mondayOf(ngày)`, `from=position`, `snapshotDate`, `jump=projection`; **không** có `add=1` | `deliveryPlanPath`, `weekLinkPath` (`delivery-plans/weekLink.ts`) |
| Bấm trên biểu đồ | `ProjectionChart` nhận prop tùy chọn `onDayClick(date)`; chỉ ngày `plannedKg ≠ 0` mới gọi; tooltip thêm một dòng gợi ý khi có prop. Trang Báo cáo không truyền prop nên không đổi | `reports/charts/ProjectionChart.tsx` |
| Bảng dự phóng | Liên kết "Lịch giao" (`<Link>`) trong ô sự kiện của dòng có `plannedKg ≠ 0` | `position/ProjectionSection.tsx` |
| Đường đi Điều chuyển | Hàm thuần mới: `search=<số TO>`, `from=position`, `factoryId`, `materialId`, `snapshotDate`, `jump` (`pending`, `transit`, `transfer`) | `transfersSearchPath`, `searchFromUrl` |
| Nút về ở Kế hoạch giao | Thêm `jump` vào đường về hiện có | `DeliveryPlanPage.tsx` (nút AC-SUP-06.13), `positionOpenPath` |
| Nút về ở Điều chuyển | Mới, cùng kiểu và cùng cách kiểm cặp như Kế hoạch giao; giữ khi đổi tab | `TransferListPage.tsx`, `PlanToolbar.tsx` |
| Nhận `jump` ở Vị thế | `PositionPage` đọc `jump` theo danh sách cho phép, khung chi tiết mở xong thì gọi lại logic thanh nhảy mục, rồi gỡ `jump` bằng `replace` | `jumpTo`, `foldToOpenOnJump` (`PositionDetailBody.tsx`, `detailLogic.ts`), `withoutOneShotParams` |

Ghi chú cho phiên code:
- `jump=pending` phải mở được mục "TO chờ xuất, chờ về" (hiện `foldToOpenOnJump` chưa biết mục này).
- Trang đầy đủ `/position/detail` cũng có liên kết; nút về luôn về khung trượt ở `/position` (AC-POS-01.115).
- Mọi tham số URL là dữ liệu không tin cậy: lọc định dạng như `pairLinks.ts`, sai thì bỏ riêng tham số đó.

## 3. Kiểm chứng

- Unit: hàm dựng và đọc URL (đúng, sai định dạng, `jump` ngoài danh sách, `weekStart` thứ 2), quyết định ngày nào bấm được, gỡ `jump` một lần.
- Trình duyệt (dữ liệu mô phỏng): đi và về cả hai trang, F5, Back, người thiếu `transfer.view` hoặc `delivery-plan.view`; VI và EN, sáng và tối, 375 / 768 / 1280 / 1536 px.
- `test:db`: `NOT_RUN` hợp lệ (không đổi SP).


## 4. Bổ sung 16/12/2026: đánh dấu ngày có lịch giao (AC-POS-01.117 → .119)

Sau khi deploy, chủ dự án thấy phải rê chuột từng ngày mới biết ngày nào bấm được. Thêm dấu ▲ trên đường "Đã lên lịch" ở ngày `plannedKg ≠ 0` (dấu riêng trong `ProjectionChart.tsx`, chỉ khi có `onDayClick`) và dòng liên kết ngày dưới biểu đồ trong `ProjectionSection.tsx`, dùng lại `deliveryPlanDayPath`. Dòng ngày cũng là chỗ bấm chính trên điện thoại và bằng bàn phím.
