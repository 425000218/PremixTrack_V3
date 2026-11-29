# M07 — `delivery-plan` (F07 Kế hoạch giao, nút "Đề xuất")

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Trạng thái code (27/10/2026, bước 10, F07):** đã có lưới tuần: `GET /delivery-plans`, `GET /delivery-plans/po-options`, `PUT /delivery-plans`, 3 SP, giao diện `/delivery-plans`; domain ở `delivery-plan/domain/planRules.ts`, `reconcile.ts` (hàm `suggestDeliveries` nằm ở `position/domain/suggestDeliveries.ts` vì `projectStock` dùng chung). **F04c đã code ngày 27/10/2026 (bước 13)**: `GET /delivery-plans/suggestions`, nút "Đề xuất", AC-SUP-05.1 → .3, dự phóng 28 ngày; không đổi SP. **Q-025 (a):** thiếu PO thì giao tối đa PO còn lại rồi ghi thiếu nguồn; "PO bổ sung sau" và BR-36d chưa làm. Nguồn: đặc tả 5.7, 6.7. Đề xuất dùng chung hàm tính một cặp và dựng "hàng về tầng 1" với dự phóng (G3).

## 1. Story và AC
F07 (bước 10): SUP-06, LOC-01, VIE-03 (phần kế hoạch). AC: `AC-SUP-06.1 → .3`, `AC-LOC-01.1 → .5`, `AC-VIE-03.1, .2`. F04c (bước 13, xong): `AC-SUP-05.1 → .3` (Q-024 đã xác nhận: F04c là bước riêng).

## 2. Flow
UF-03 (đặc tả 6.7).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Xem lưới tuần (`GET /delivery-plans`) | week (Thứ 2), factoryId, materialId, supplierId, search | `usp_DeliveryPlan_GetWeek`; đối chiếu BR-26b (đã nhận theo ngày nhận thực tế, còn thiếu) | 200 (tấn, tối đa 3 số lẻ); 400 tuần không bắt đầu Thứ 2; 403 ngoài phạm vi |
| Danh sách PO còn lại của cặp (`GET /delivery-plans/po-options`) | factoryId, materialId | `usp_DeliveryPlan_PoOptions`, xếp FIFO theo ngày tạo | 200; 403 |
| Lưu cả lưới (`PUT /delivery-plans`) | `weekStart`, `factoryId?`, `materialId?` (phạm vi lưu), `lines[]`: factoryId, materialId, supplierId, poNumber?, note?, `planned[7]` (tấn > 0, ≤ 3 số lẻ, ô trống `null`), `lastUpdatedAt` (mốc của GET) | BR-26, BR-26c, BR-33; trùng khóa khi có PO → 409; cảnh báo vượt PO còn lại (BR-26d) vẫn lưu; `usp_DeliveryPlan_SaveWeek` (TVP, **một transaction**) | 200 `{weekStart, lastUpdatedAt, changedCells, warnings[]}`; 400/409 (trùng PO cùng ngày, hoặc mốc lệch "Lưới đã được người khác lưu, tải lại") và **không ghi dòng nào**; 403 (thiếu `delivery-plan.edit` hoặc ngoài phạm vi). Gửi TOÀN BỘ dòng của phạm vi lưu: dòng cũ không còn trong lưới bị xóa |
| Đề xuất lịch giao, **F04c, đã code (bước 13)** (`GET /delivery-plans/suggestions`; quyền `delivery-plan.edit`) | `weekStart` (bắt buộc), factoryId, materialId | C = ngày chốt mới nhất; E = max(C+1, hôm nay), H = Chủ nhật; BR-36, BR-36a, BR-36b, BR-36c; **chỉ đọc**, làm tròn tấn 3 số lẻ ở server | 200: `status` (`OK`, `PAST_WEEK`, `NO_SNAPSHOT`), `pairs[]` chỉ cặp có lần giao trong tuần, số lần giao trước tuần hoặc thiếu nguồn (mỗi cặp: lần giao kèm giải thích, `beforeWeekCount`, `shortage`); tuần đã qua hoặc chưa có ngày chốt: không có cặp nào; 400 tuần sai; 403 (thiếu `delivery-plan.edit`, ngoài phạm vi) |

## 4. SP và migration
Đã có (bước 10, `database/procedures/delivery-plan/`, kiểu TVP `_types/DeliveryPlanChangeList.sql`; chủ dự án đã chạy, `test:db` PASS 190/190 ngày 27/10/2026): `usp_DeliveryPlan_GetWeek` (3 tập: mốc `LastUpdatedAt`, dòng kế hoạch, phiếu nhận), `usp_DeliveryPlan_SaveWeek` (TVP I/U/D, nhật ký BR-53, trả mốc mới và tổng theo PO), `usp_DeliveryPlan_PoOptions`. Nút "Đề xuất" dùng lại `usp_Position_LoadSnapshot` (qua `LoadSuggestionBasesService`), không ghi, **không SP mới ở bước 13**. **Q-003 đã chốt (b) ngày 27/10/2026 (chủ dự án):** `GET /delivery-plans` trả kèm `lastUpdatedAt` = `MAX(UpdatedAt)` của tuần theo phạm vi lưới; `PUT /delivery-plans` gửi lại giá trị đó; `usp_DeliveryPlan_SaveWeek` so lại trong transaction có `UPDLOCK`, lệch thì `THROW 50409` và giao diện báo "Lưới đã được người khác lưu, tải lại" (409, không ghi dòng nào). Migration: không đổi schema, `UpdatedAt` đã có.

## 5. Quyền và phạm vi nhà máy
`delivery-plan.view` (4 vai trò; FACTORY nhà máy gán); `delivery-plan.edit` (PLANNER mọi nhà máy; FACTORY nhà máy gán) sau bước 5a; ADMIN bỏ. Sửa BR-26c "sửa: PLANNER, FACTORY (nhà máy được gán)" ở bước 5a.

## 6. Danh sách (GV-08)
Lưới tuần là màn hình nhập liệu: có lọc nhà máy, NL, NCC, tìm; **không phân trang** (chủ dự án chốt phương án (a) ngày 27/10/2026, Q-023 `CONFIRMED`). Lý do: nút Lưu gửi cả lưới trong một transaction và dòng không còn trong lưới bị xóa, nên cắt trang buộc lưu theo trang (dễ mất dòng, mốc `lastUpdatedAt` theo trang). Lọc NM, NL, NCC và tìm chỉ là lọc hiển thị; khi đang lọc NCC hoặc tìm thì giao diện tắt nút Lưu (lưới lọc không đủ dòng của phạm vi lưu). Chờ giảng viên xác nhận.

## 7. Audit
Lưu lưới: **tóm tắt** (số ô đổi, tổng cũ → mới theo kg) vì `Detail` ≤ 1000 ký tự (Q7). Người tạo dòng ở `CreatedBy`.

## 8. Swagger
`GET /delivery-plans`, `/delivery-plans/po-options`, `PUT /delivery-plans` (đã có, nhóm "Kế hoạch giao"); `GET /delivery-plans/suggestions` (đã có, F04c).

## 9. Test phải có
**Đã có (bước 10):** `unit/deliveryPlanRules.test.ts` (gồm BR-26d), `e2e/delivery-plan.e2e.test.ts`, `unit/deliveryPlanSqlContract.test.ts`, `db/deliveryPlan.db.test.ts`; đối chiếu ở `TRUY-VET-AC.md`. F04c (bước 13): `e2e/delivery-plan-suggestions.e2e.test.ts`, `unit/pairProjection.test.ts`; `suggestDeliveries`, `suggestDeliveriesExpected` và năm ví dụ BR-36c đã có từ bước 0. Danh sách ban đầu: BR-26d (cảnh báo vượt PO), năm ví dụ BR-36c (mục 15 đặc tả). API: lưu rồi tải lại giống hệt (AC-07.01), FACTORY nhà máy khác 403, VIEWER 403, lỗi một dòng không ghi gì. CSDL: `SaveWeek` hoàn tác khi lỗi một dòng. Nháp không lưu không đổi CSDL.

## 10. Phụ thuộc
`import` (PO, phiếu nhận), `position` (hàm tính, SP). Cung cấp "thiếu nguồn" cho M08 (F08b).

## Đề xuất xuất Excel và chụp lịch gửi NCC (chủ dự án duyệt 14/11/2026)

- Story, AC: US-DEL-01 (`AC-DEL-01.1` → `.4`), US-DEL-02 (`AC-DEL-02.1` → `.10`); đặc tả 1.3.5 mục 5.7.
- Chỉ giao diện (`client/src/delivery-plans/`): chép từ bản FE `planExport.ts` (hàm `planExportRows` kèm test), `snapshotCanvas.ts`, `zipStore.ts`; dựng lại hộp thoại theo khung bản 3 (#100). 29/11/2026 (chủ dự án duyệt, như FE): thêm `snapshotGroups.ts` (phạm vi 3 chiều, "Xuất theo") và `snapshotStore.ts` ("Đã gửi", nhật ký, ghi chú trong `localStorage`, hai khóa `premixtrack_delivery_snapshot*`, chốt chặn `clientTokenStorage.test.ts` cho phép đúng file này), `AC-DEL-02.8` → `.10`. Lưu ảnh vào folder server (`AC-DEL-02.11`): `POST /delivery-plans/snapshots`, `services/save-snapshot-image.service.ts`, cổng `SnapshotImageStore` ở `ports.ts`, `infrastructure/local-snapshot-image-store.ts`, `domain/snapshotExport.ts`; không SP, không bảng, không audit (như FE); biến `SNAPSHOT_EXPORT_DIR`.
- Không thêm API, SP, bảng, quyền (`delivery-plan.view`, Q-078). Audit: không.
- Test phải có: dựng chuyến từ `PlanLine`, xếp thứ tự, nháp có trạng thái "Nháp"; chụp lịch chỉ lấy chuyến đã lưu và đúng một NCC; ZIP đúng số ảnh; ảnh không chứa tồn, mức, ghi chú dòng.

## Đề xuất lên lịch giao từ chi tiết cặp và quay lại Vị thế (chủ dự án duyệt 15/11/2026)

Đã code 15/11/2026 (`AC-SUP-06.10` → `.14`; đọc và kiểm tham số URL là hàm thuần ở `client/src/position/pairLinks.ts`). Chủ dự án chốt 15/11/2026 ba điểm khác bản FE: giao diện không tự điền số lượng vào ô ngày (G3), tuần mở ra là tuần mặc định của trang, không tô dòng "vừa lưu" khi quay lại Vị thế.

- Story, AC: US-SUP-06 `AC-SUP-06.10` (nút "+ Lịch giao" từng dòng PO và nút chung ở chi tiết cặp), `.11` (trang đọc `factoryId`, `materialId`, `po` từ URL, lọc sẵn, mở sẵn hộp "Thêm dòng"; đã có dòng cùng khóa thì tô dòng đó), `.12` (tham số sai thì bỏ qua), `.13` (nút "← Quay lại Vị thế" khi `from=position`), `.14` (ẩn nút khi thiếu `delivery-plan.edit` hoặc ngoài phạm vi). Flow: UF-09 nhánh V → Y, tiếp UF-03.
- I-P-O: không thêm API. Vào: tham số URL `factoryId`, `materialId`, `po`, `from`, `snapshotDate`. Xử lý ở giao diện: đặt bộ lọc, điền sẵn `AddLineDialog` (nhà máy, nguyên liệu, PO, nhà cung cấp theo PO từ `GET /delivery-plans/po-options` hiện có), hỏi bỏ nháp bằng `guard()` hiện có. Ra: chưa bấm "Lưu kế hoạch" thì chưa ghi; quay lại `/position?snapshotDate=…&open=…` (`AC-POS-01.22`, M04).
- Chỉ giao diện: `client/src/delivery-plans/DeliveryPlanPage.tsx`, `AddLineDialog.tsx`; `client/src/position/PositionDetailBody.tsx`. SP, migration, quyền mới, audit: không.
- Test phải có (tên ca chứa mã AC): đọc tham số URL hợp lệ và sai; hộp "Thêm dòng" điền sẵn đúng, không có số lượng; PO không còn thì "không PO" kèm thông báo; nút quay lại chỉ có khi `from=position`; thiếu quyền thì không mở hộp.

## Đề xuất tham số mở hộp dùng một lần (chủ dự án duyệt 16/11/2026)

Đã code 16/11/2026 (`AC-SUP-06.15`; `withoutOneShotParams` ở `pairLinks.ts`, `DeliveryPlanPage.tsx` gỡ bằng `replace`). Nguồn: kiểm production 16/11/2026, tải lại trang hoặc bấm Back của trình duyệt thì hộp "Thêm dòng" mở lại vì URL còn tham số.

- Story, AC: US-SUP-06 `AC-SUP-06.15` (sửa `AC-SUP-06.10`, `.11`: liên kết từ chi tiết cặp có `add=1`; không có `add=1` thì chỉ lọc).
- I-P-O: không thêm API. Vào: tham số URL `add`. Xử lý ở giao diện: chỉ mở hộp hoặc tô dòng khi `add=1`, xong thì gỡ `add` và `po` bằng thay thế, giữ `factoryId`, `materialId`, `from`, `snapshotDate`. Ra: không ghi gì.
- Chỉ giao diện: `client/src/position/pairLinks.ts`, `client/src/delivery-plans/DeliveryPlanPage.tsx`. SP, quyền, audit: không.
- Test phải có (tên ca chứa mã AC): liên kết có `add=1`; đọc tham số có và không có `add`; URL sau khi xử lý không còn `add`, `po`.

## Đề xuất chế độ Tuần (thẻ theo ngày) và Tháng (chủ dự án yêu cầu và duyệt 17/11/2026, PR #156; đã code 17/11/2026)

Nguồn: yêu cầu giao diện đẹp hơn (17/11/2026), bản FE `WeekView.tsx`, `MonthView.tsx` (chỉ đọc). Câu hỏi: Q-095 (chế độ mặc định), Q-096 (dời chuyến đã nhận), Q-097 (nguồn dữ liệu Tháng).

- Story, AC: US-DEL-03 `AC-DEL-03.1` → `.14` (thêm cuối mục US-DEL-02 của `USER-STORIES.md`). Nối `AC-SUP-06.x` (lưới tuần giữ nguyên ở chế độ Bảng) và `AC-VIE-01.7` → `.9` (nhóm theo NCC, `tripStatus`). BR: BR-26, BR-26b (đã nhận theo ngày nhận thực tế), BR-26c (sửa: PLANNER, FACTORY nhà máy gán), BR-26d (cảnh báo vượt PO khi Lưu). Quyền: `delivery-plan.view` (xem Tuần, Tháng), `delivery-plan.edit` (kéo thả, "Dời sang ngày…"); không thêm mã.
- **I-P-O (chỉ giao diện, không API mới):**

| Chức năng | Input | Processing | Output |
|---|---|---|---|
| Chọn chế độ | URL `view=week\|month\|table`, `month=yyyy-MM` (chỉ Tháng), tham số hiện có (`factoryId`, `materialId`, `weekStart`, `from`, `snapshotDate`, `add`, `po`) | hàm thuần đọc, kiểm, dựng tham số (cạnh `weekLink.ts`); sai thì bỏ; ghi bằng thay thế | Chế độ Tuần, Tháng hoặc Bảng; Bảng giữ nguyên |
| Tuần (xem) | nháp `DraftLine[]` đang có (cùng state với Bảng), `days`, `today` | `tripsFromDraft` (đã có) dựng chuyến; thêm hàm thuần gom chuyến một ngày theo NCC (dùng lại `groupBySupplier` của `dashboard/deliverySchedule.ts` hoặc chuyển về `planTrips.ts`); trạng thái qua `tripStatus` (G3); tổng ngày cộng số có sẵn (`dayTotals`) | 7 cột ngày, thẻ theo NCC; 200 từ `GET /delivery-plans` đã có |
| Dời chuyến | `lineKey`, ngày nguồn, ngày đích | hàm thuần `moveCell` (chép ý bản FE: cộng dồn đích, ô đích nhập dở thì không dời; làm tròn 3 số lẻ), ghi ngăn xếp hoàn tác; **không gọi API** | nháp đổi hai ô, dải "Đã dời … (chưa lưu)" + Hoàn tác; ghi CSDL chỉ khi "Lưu kế hoạch" (`PUT /delivery-plans` hiện có: 200, 400, 403, 409) |
| Tháng (xem) | tháng, bộ lọc | `weeksOfMonth` (4 → 6 Thứ 2), `GET /delivery-plans?weekStart=` song song từng tuần (Q-097), cộng tấn, đếm chuyến, bậc đậm nhạt bằng hàm thuần | lưới tháng; tuần lỗi thì ô không hiện số; bấm ngày → `view=week&weekStart=` |

- Chỉ giao diện: `client/src/delivery-plans/` (`WeekView.tsx`, `MonthView.tsx`, `TripDialog.tsx`; hàm thuần `planCalendar.ts`; `DeliveryPlanPage.tsx` sửa để đọc `view`), `client/src/i18n/messages/deliveryPlans.ts`. **Không chạm** `server/`, `database/`, khung chi tiết cặp (`AC-POS-01.29`, `.33` giữ nguyên, đo lại).
- Danh sách (GV-08): Tuần, Tháng là lịch; lọc, tìm dùng bộ lọc chung (mục 6, Q-023); không phân trang.
- Kéo thả HTML5 gốc, không thêm thư viện (`DANH-SACH-CONG-NGHE-XIN-DUYET.md` không đổi); thay thế cho cảm ứng và bàn phím: hộp chi tiết chuyến + "Dời sang ngày…" (WCAG 2.5.7).
- Test phải có (tên ca chứa mã AC; test thuần ở `server/tests/unit/` như `deliveryPlanExportSnapshot.test.ts`): gom NCC và thứ tự; trạng thái gọi `tripStatus`; `moveCell` (cộng dồn, ô nhập dở, cùng ngày, ngoài 0 → 6); hoàn tác nhiều bước; đọc và dựng URL `view`, `month`; bậc đậm nhạt; tuần tải lỗi không thành số 0; mặc định theo Q-095; không có `draggable` khi thiếu `delivery-plan.edit`; quét tĩnh (không `localStorage`, không so `received` với `planned` ngoài `tripStatus`). Đo trên API giả (xem `AC-DEL-03.12`, `.13`): không cuộn ngang ở 375, 768, 1280 px; số đo thật ghi vào PR.
