# M04 — `position`, `demand-override` (F04 Vị thế, nhu cầu sửa tay, dự phóng, đề xuất lịch)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **F04a (bước 6) đã code ngày 26/10/2026**: bảng vị thế, chi tiết cặp, ngày chốt. **F04b (bước 12) đã code ngày 27/10/2026**: nhu cầu tháng sửa tay, cờ PO trễ hạn nhận, cờ BR-49 → BR-51. **F04c (bước 13) đã code ngày 27/10/2026**: dự phóng 28 ngày ở chi tiết cặp; đề xuất lịch giao thuộc M07 (`GET /delivery-plans/suggestions`), dùng chung `pair-projection.ts` và `domain/`. `domain/` chép từ FE và test domain có từ bước 0. Nguồn: đặc tả 5.4. Đây là **module lõi**; M05, M07, M08 dùng lại kết quả của module này.

## 1. Story và AC
POS-01, POS-02 (phần BR-48 đã có, xem M11), LOC-03, VIE-02. AC: `AC-POS-01.1 → .5`, `AC-POS-02.3, .4`, `AC-LOC-03.1 → .5`, `AC-VIE-02.1, .2`. Chia theo E.3: bước 6 (F04a bảng, chi tiết), bước 12 (F04b sửa tay, PO trễ, cờ BR-49 → BR-51), bước 13 (F04c dự phóng 28 ngày, đề xuất lịch).

**Bổ sung 14/12/2026 (chủ dự án duyệt và code 14/12/2026, phần A):** hiện TO chờ xuất, chờ về và "sau xuất". AC: `AC-POS-01.94 → .106`. Quy tắc: BR-81, BR-82. Kế hoạch: `docs/plans/TASK-to-cho-xuat-plan.md`.

**Bổ sung 16/12/2026 (chủ dự án duyệt, chưa code):** đi hai chiều từ chi tiết cặp sang Kế hoạch giao (ngày có lịch giao ở dự phóng) và Danh sách TO (số TO), nút quay lại về đúng mục. Chỉ giao diện. AC: `AC-POS-01.107 → .116`. Kế hoạch: `docs/plans/TASK-lien-ket-hai-chieu-plan.md`.

- `domain/pendingTransfer.ts` tính chờ xuất, chờ về, "sau xuất" và danh sách TO; `stockDays` (tách từ `calculatePosition`) là đường tính chung của số ngày, ngày hết hàng, mức.
- `GET /position`, `GET /position/detail` trả thêm `pendingTransfer` mỗi dòng (null khi không có TO chờ hoặc ngày chốt cũ); chi tiết trả thêm `lines.pendingTransfers`; mỗi ngày dự phóng thêm `plannedOutKg`, `plannedInKg`.
- Không SP mới hay sửa: tập TO chờ lấy từ `usp_Position_LoadSnapshot`, mã nhà máy bên kia lấy từ `usp_Factory_List` (chỉ trả mã ra ngoài, kể cả với người phạm vi ASSIGNED).

## 2. Flow
UF-09 (vị thế → chi tiết → sửa nhu cầu), UF-11a (thanh dữ liệu cũ).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Bảng vị thế (`GET /position`, **đã code, bước 6**) | snapshotDate (mặc định mới nhất), factoryId, category, group, level, flag, search, sort, order, page, pageSize | `usp_Position_LoadSnapshot` trả dữ liệu thô; `domain/calculatePosition` tính một lần ở Service (BR-03 → BR-16a, BR-34 → BR-36a); phân trang, sắp xếp **sau khi tính** | 200 + meta, mỗi cặp theo bảng đặc tả 5.4; 404 ngày chốt chưa nạp; 403 nhà máy ngoài phạm vi; 400 |
| Xuất Excel bảng vị thế (`GET /position/export`, **đã code, US-POS-03**) | Cùng bộ lọc, tìm, sắp xếp như `GET /position` (bỏ qua page, pageSize); `columns` (khóa cột theo thứ tự hiển thị, bỏ trống = cột mặc định), `lang` (vi, en) | Dùng chính `ListPositionService` (lấy mọi trang, trần 5000 dòng) rồi `domain/positionExport` chọn cột, gắn nhãn VI/EN, kiểu ô; `infrastructure/excel/position-workbook.ts` ghi `.xlsx`; không SP mới, không audit | 200 file `vi-the-<yyyyMMdd>.xlsx` (không bọc JSON); 400 (cột, lang, tham số, quá 5000 dòng); 403; 404 ngày chốt chưa nạp |
| Chi tiết cặp (`GET /position/detail`, **đã code, bước 6**; **dự phóng 28 ngày: đã code, bước 13**, trường `projection`, null khi không có nhu cầu) | snapshotDate, factoryId, materialId | Thành phần tính, ngưỡng, dòng PO (FIFO, tuổi), TO đi đường, lệnh khóa, phiếu nhận sau C, dự phóng 28 ngày | 200; 403; 404 |
| Ngày chốt có dữ liệu (`GET /position/snapshot-dates`, **đã code, bước 6**) | — | `usp_Position_ListSnapshotDates` | 200 (mọi người đã đăng nhập) |
| Danh sách dòng nhu cầu sửa tay (`GET /demand-overrides`, **đã code, bước 12**) | factoryId, materialId, month (YYYY-MM), tìm, sắp xếp, phân trang Tất cả/50/20/10 | `usp_DemandOverride_List` | 200 + meta; 400; 403 |
| Lịch sử một cặp và tháng sửa được (`GET /demand-overrides/history`, **đã code, bước 12**; đường dẫn thêm so với bản duyệt) | factoryId, materialId | `usp_DemandOverride_History`; domain `editableMonths`, `defaultEffectiveDate`, `latestOverride` | 200 (`latestSnapshotDate`, `editableMonths`, `items` có `isLatestOfMonth`); 403; 404 |
| Sửa, bỏ nhu cầu tháng (`POST /demand-overrides`, **đã code, bước 12**) | factoryId, materialId, month (tháng của ngày chốt mới nhất hoặc tháng sau), kg ≥ 0 hoặc rỗng (bỏ), reason bắt buộc, ngày áp dụng | BR-05a, BR-05b: mỗi lần là một dòng mới; NM, NL ngừng hoạt động → 400; cờ `DEMAND_OVERRIDE` | 201; 400 (âm, thiếu lý do); 403 (thiếu `demand-override.edit` hoặc ngoài phạm vi); 404 |
| Dự phóng 28 ngày (trong `GET /position/detail`) và đề xuất lịch (`GET /delivery-plans/suggestions`, thuộc M07; **đã code, bước 13**) | tuần (Thứ 2), bộ lọc | Dùng chung hàm tính một cặp (G3) | Xem M07 |

## 4. SP và migration
Đã soạn (bước 6, chờ chủ dự án chạy lên SQL Server): `usp_Position_LoadSnapshot` (11 tập kết quả theo thứ tự: Config, Pairs, Movement, DemandOverride, Blocks, Transit, PoLines, ReceiptsAfter, PoBatch, DeliveryPlans, LastSupplier; tham số `@SnapshotDate`, `@FactoryID`, `@MaterialID`, `@OnlyUserID`), `usp_Position_ListSnapshotDates`. Bước 12 (chờ chủ dự án chạy): `usp_DemandOverride_List`, `usp_DemandOverride_History`, `usp_DemandOverride_Create`; `usp_Position_LoadSnapshot` mở rộng lên **12 tập** (tập 1 thêm `UnusedStockDays`, `ReorderCoverDays`, `UsageDeviationPct`; tập 3 lùi ngày đầu về đầu tháng của C − `UnusedStockDays` khi sớm hơn tháng trước; tập 12 `MovementCoverage` = ngày chốt Movement sớm nhất, BR-49 "chưa đủ dữ liệu"). SP **chỉ trả dữ liệu thô** (không `/ 30`, không `ISNULL(LeadTimeDays, 7)`, G3). Kiểm execution plan cho `usp_Position_LoadSnapshot` (đọc nhiều bảng, đo trước khi thêm chỉ mục; chạy SQL cần chủ dự án duyệt). Migration: không đổi schema; `fact_Demand_Override` chỉ thêm dòng (G2a).

**Bước 13 (F04c): không đổi SP.** Repository map thêm `PairDeliveryDays`, `PairDeliveryQtyKg` (SP đã trả sẵn) để tính lượng một chuyến BR-36a.

## 5. Quyền và phạm vi nhà máy
`position.view` (4 vai trò; FACTORY chỉ nhà máy gán); `demand-override.edit` (PLANNER, FACTORY nhà máy gán) sau bước 5a. Phạm vi lạ → từ chối (G5).

## 6. Danh sách (GV-08)
Bảng vị thế: lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã, tên NL; sắp xếp DOI, mức...; phân trang Tất cả/50/20/10 (tại tầng ứng dụng sau khi tính, vì mức, DOI là kết quả của domain). Lịch sử nhu cầu sửa tay. Cột tham khảo thêm (AC-POS-01.17): Ngày được bảo vệ (`coverDoi`), Cần hàng về trước (`needByDate`, tầng 1, Q-065), Đặt muộn nhất (`orderByDate`, BR-34a), Tiêu hao tháng trước (`prevMonthUsageKg`), Tiêu hao MTD, Dự báo tháng; sắp xếp sau khi tính. Hai mốc ngày chạy `projectStock` cho cả danh sách (`LoadPositionRowsService` với `withSchedule`), SP không đổi. Thêm "Ngưỡng %" (`usageProgressPct`) và "Lịch giao 7N" (`delivery7dKg`), tắt mặc định, công thức BR-54 (AC-POS-01.18, .19).

## 7. Audit
Sửa, bỏ nhu cầu tháng: giá trị cũ và mới ở `Detail` (JSON, ≤ 1000 ký tự; Q7). Xem không ghi.

## 8. Swagger
Các đường dẫn ở mục 3. Giao diện: `/position` (bảng) và `/position/detail?factoryId=&materialId=&snapshotDate=` (chi tiết cặp, trang riêng thay vì hộp thoại để mở được bằng liên kết). Gói phản hồi `{ success, message, data, meta }`.

## 9. Test phải có
Bước 12 đã có: `stockFlags` (BR-49 → BR-51, đáp án tính tay), `demandOverrideDomain` (`demandOverride.ts`, `overrideRules.ts`), `e2e/demandOverride`, `unit/demandOverrideSqlContract`, `db/demandOverride`. Domain (đã có): `positionExpected` (đáp án 72 cặp), `positionDomain`, `projectStock`, `poAge`, `poPendingDomain`, `movementDomain`, `onHandDomain`. API: không token 401, FACTORY ngoài phạm vi 403, ngày chưa nạp 404. CSDL: SP trả cột đúng, `fact_Demand_Override` chỉ thêm dòng. Nhất quán: tổng ô mức = số dòng bảng vị thế (AC-VIE-01.3). Test chứa mã AC (D4).

## 10. Phụ thuộc
`import` (dữ liệu ngày chốt), `master-data` (danh mục, ngưỡng, cặp theo dõi), `demand-override` import `position` và `import` (đo ở README mục 3). Dữ liệu từ `blocks`, `delivery-plan` (qua SP). Được dùng bởi M05, M07, M08.

## Đề xuất TASK-du-bao-chot (ĐÃ DUYỆT 08/11/2026, Q-068 → Q-075; sẵn sàng code PR-A/B/C)
Đã được chủ dự án duyệt; chưa code. Nếu duyệt: `usp_Position_LoadSnapshot` bỏ `OUTER APPLY` chọn version dự báo, thêm 3 tập kết quả thô ở cuối (`ForecastVersions`, `ForecastRows`, `ForecastSelections`); hàm thuần `domain/forecastSelection.ts` (`selectForecast`, BR-55) điền `forecastMonthKg`, `forecastVersionDate`, `forecastSource` cho từng cặp; chi tiết cặp ghi "Dự báo theo file ngày … (mặc định/đã chọn)" (`AC-POS-01.20`). Mọi chỗ khác dùng dự báo (BR-05a, 06b, 07, 12c, 37, 51, 54, gợi ý, bảng điều khiển) đi qua cùng đường này. Kế hoạch: `docs/plans/TASK-du-bao-chot-plan.md`.

## Đề xuất xuất Excel vị thế (chủ dự án duyệt 14/11/2026)

- Story, AC: US-POS-03, `AC-POS-03.1` → `.5` (`docs/chuyen-giao/USER-STORIES.md`); đặc tả 1.3.5 mục 5.4.
- I-P-O: bộ lọc, sắp xếp, cột đang hiện → **API xuất riêng `GET /position/export`** (chốt khi code, 14/11/2026: dựng file ở server để lấy đủ mọi trang, kiểm phạm vi nhà máy ở server, giao diện không thêm thư viện) theo mẫu `export-purchase-requests.service.ts` → file `.xlsx` ô số, ô ngày, chống công thức. **Đã code.**
- SP: không thêm (dùng SP đọc vị thế đang có). Quyền: `position.view`, phạm vi nhà máy như màn xem (Q-078). Audit: không (chỉ đọc).
- Test phải có: hàm thuần dựng hàng Excel (tiêu đề theo ngôn ngữ, ô số, ô ngày, chống công thức), FACTORY chỉ ra cặp nhà máy gán.

## Đề xuất thao tác tại chi tiết cặp và mở khung bằng URL (chủ dự án duyệt 15/11/2026)

Đã code (15/11/2026): AC-LOC-03.6, .7, AC-POS-01.21 và `AC-POS-01.22` (`open=`; khung lấy cặp từ URL, đóng khung và đổi dòng dùng `replace`; chọn dòng ở bảng cũng ghi `open` để Back từ Kế hoạch giao về đúng cặp). Nguồn: đi thử cùng luồng trên bản FE và bản 3 ngày 15/11/2026 (PR #133).

- Story, AC: US-LOC-03 `AC-LOC-03.6`, `.7` (mục "Nhu cầu tháng" một khối, lịch sử gập, không cuộn ngang); US-POS-01 `AC-POS-01.21` (bảng PO ở khung trượt không cuộn ngang), `AC-POS-01.22` (`/position?…&open=<factoryId>-<materialId>` tự mở khung). Chi tiết cặp còn là nơi đặt nút của `AC-LOC-02.6 → .8` (M06) và `AC-SUP-06.10`, `.14` (M07). Flow: UF-09 (nhánh R → T, V → Y).
- I-P-O: không thêm API. Vào: `GET /position/detail`, `GET /demand-overrides/history` (tháng được sửa, lịch sử), tham số `open` trên URL. Xử lý ở giao diện: chọn tháng trong hộp thoại (mặc định tháng của ngày chốt đang xem, không còn thì tháng đầu tiên server trả), gập lịch sử, ẩn cột theo `layout`, đọc và gỡ `open`. Ra: `POST /demand-overrides` như hiện có; DOI, mức do server tính lại (G3).
- Chỉ giao diện: `client/src/position/` (`PositionDetailBody.tsx`, `DemandOverrideSection.tsx`, `PositionPage.tsx`). SP, migration, bảng: không. Quyền: không thêm mã (`position.view`, `demand-override.edit`); phạm vi nhà máy do server kiểm (G5). Audit: không đổi.
- Test phải có (tên ca chứa mã AC): mục nhu cầu chỉ một nút "Sửa", nút "Bỏ sửa tay" và "Dùng Forecast mới" theo điều kiện; lịch sử đóng mặc định, đủ 6 thông tin; khung trượt không có cột "Trạng thái dòng"; `open=` hợp lệ mở khung, sai định dạng thì bỏ qua, đóng khung gỡ `open`.

## Đề xuất tối ưu khung chi tiết cặp (chủ dự án duyệt 16/11/2026)

Đã code 16/11/2026 (`AC-POS-01.23` → `.29`; chủ dự án sửa 16/11/2026 sau số đo 2016 px: bảng dự phóng đóng mặc định sau nút "Xem bảng dự phóng", khung trượt bỏ tiêu đề nhóm; đo lại 1487 px bằng API giả). Hàm thuần `projectionEventIndexes` ở `detailLogic.ts`; khung trượt dùng `compact` của `Drawer`, `Card`. Nguồn: kiểm production `5c0ac49` ngày 15 → 16/11/2026: khung dài 2672 px trong vùng nhìn 615 px; ba thẻ Tồn kho, Tiêu hao, Ngưỡng cộng 550 px; bảng dự phóng 776 px trong 663 px; ba mục rỗng cộng 401 px.

- Story, AC: US-POS-01 `AC-POS-01.23` (một thẻ lưới chồng đôi), `.24` (bảng dự phóng 3 cột chồng), `.25` (bảng đóng mặc định sau nút "Xem bảng dự phóng"; mở ra chỉ ngày có sự kiện, có nút "Xem đủ 28 ngày"), `.26` (bảng PO chồng ô), `.27` (mục rỗng một dòng), `.28` (thanh nhảy mục), `.29` (khung ≤ 1500 px ở 1536 × 730 px với cặp mẫu). Chủ dự án chốt 16/11/2026: `.23 → .27` áp dụng cho cả khung trượt và trang đầy đủ; thanh nhảy mục, giảm đệm và bỏ dòng tiêu đề nhóm chỉ ở khung trượt (nhóm giữ `role="group"` và `aria-label`; trang đầy đủ giữ tiêu đề).
- I-P-O: không thêm API. Vào: `GET /position/detail` (đã có đủ `position`, `projection.days` kèm `state1`, `state2`, `lines`). Xử lý ở giao diện: sắp xếp lại ô, chọn ngày có sự kiện theo giá trị và trạng thái server trả (không tính lại số, G3), ẩn thẻ rỗng. Ra: không ghi gì.
- Chỉ giao diện: `client/src/position/PositionDetailBody.tsx`, `ProjectionSection.tsx`, `detailLogic.ts`, `ui/Drawer.tsx` nếu cần chỗ cho thanh nhảy mục, chuỗi i18n. SP, migration, quyền, audit: không.
- Test phải có (tên ca chứa mã AC): hàm thuần chọn ngày có sự kiện (ngày đầu, cuối, có hàng về, đổi trạng thái); thẻ lưới đủ mọi số cũ; mục rỗng không vẽ bảng; đo trình duyệt cho `.24`, `.26` (không cuộn ngang ở 1280 px và 375 px) và `.29` (ghi số đo thật).

## Đề xuất tối ưu khung chi tiết trên điện thoại (chủ dự án duyệt 16/11/2026)

Đã code 16/11/2026, cắt thêm cùng ngày sau số đo production 1878 px của `.33` (ghi chú dự phóng sau nút xem bảng, mốc một dòng mỗi mốc, thẻ Nhu cầu gọn một hàng, đệm PO hẹp, nút thanh nhảy ≥ 40 px dưới 1024 px; đo lại bằng API giả đã chỉnh: 1636 px) (`AC-POS-01.30` → `.34`; đo bằng API giả ở 375 × 812 px: nội dung cuộn 1732 px, ô lớn nhất 64 px, chân khung 57 px một hàng, vùng nhìn 686 px). Nguồn: đo production `ebc4f0e` ở 375 × 812 px ngày 16/11/2026: nội dung cuộn 2080 px, vùng nhìn 630 px (tiêu đề 52, thanh nhảy 53, chân khung 113 px); thẻ Tồn kho 627 px (ô cao tới 126 px do nhãn xuống dòng); thẻ PO 456 px cho 2 dòng.

- Story, AC: US-POS-01 `AC-POS-01.30` (nhãn một dòng, ô ≤ 80 px), `.31` (dòng PO thành khối hai dòng), `.32` (chân khung một hàng, vùng nhìn ≥ 680 px), `.33` (nội dung cuộn ≤ 1750 px với cặp mẫu), `.34` (bảng dự phóng hiện kg số nguyên, mọi bề rộng), `.35` (nhãn mức cách thanh nhảy mục ≥ 8 px), `.36` (liên kết "Xem tất cả TO của nguyên liệu này" sang `/transfers?search=<mã nguyên liệu>`, cần `transfer.view`; khung trượt luôn nhãn ngắn "Xem tất cả TO", trang đầy đủ nhãn dài từ 640 px), `.37` (màn Điều chuyển đọc `?search=`), `.38` (chủ dự án duyệt 18/11/2026: từ 640 px thanh nhảy mục của khung trượt hiện thêm mã nhà máy · mã nguyên liệu — tên nguyên liệu cùng hàng, canh phải, cắt ba chấm, `title` đủ tên, `aria-hidden`; dưới 640 px và trang đầy đủ giữ nguyên). `.30 → .33` chỉ áp dụng dưới 640 px.
- I-P-O: không thêm API. Vào: `GET /position/detail` như hiện có. Xử lý ở giao diện: đổi bố cục theo bề rộng, làm tròn khi hiển thị (không đổi giá trị, G3). Ra: không ghi gì.
- Chỉ giao diện: `client/src/position/PositionDetailBody.tsx`, `ProjectionSection.tsx`, `PositionPage.tsx` (chân khung), `ui/Drawer.tsx` nếu cần, chuỗi i18n. SP, migration, quyền, audit: không.
- Test phải có (tên ca chứa mã AC): nhãn ngắn và nút rút gọn có trong VI và EN; số dự phóng làm tròn; đo trình duyệt ở 375 × 812 px cho `.30`, `.32`, `.33` (ghi số đo thật) và kiểm lại 1536 px không đổi (AC-POS-01.29).

## Cột "Dự báo" hiện nhu cầu đang dùng (chủ dự án duyệt 22/12/2026)

- Story, AC: US-POS-01, `AC-POS-01.120` → `.126`.
- I-P-O: không thêm API. `GET /position` đã trả `demandOverrideKg`, `demandMonthKg`, `forecastMonthKg`; `GET /position/summary` thêm `demandMonthKg` (Σ ở `domain/positionSummary.ts`); `GET /position/export` thêm cột `demandMonthKg`.
- Hiển thị: số chính = `demandMonthKg`; cặp sửa tay thêm nhãn "Sửa tay" và dòng "File: …" (`manualFileText` ở `client/src/position/positionColumns.ts`). Sắp xếp chính `demandMonthKg`, phụ `usageProgressPct`, `forecastMonthKg`.
- SP, migration, bảng, công thức, mã quyền: không đổi.
- Test: `server/tests/unit/positionDemandShown.test.ts`.
