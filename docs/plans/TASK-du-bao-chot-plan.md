# TASK-du-bao-chot — Chọn "file chốt" cho dự báo và nạp file dự báo riêng từng nhà máy (kế hoạch thiết kế, 08/11/2026)

Trạng thái: **ĐÃ DUYỆT 08/11/2026 (chủ dự án đồng ý toàn bộ đề xuất, Q-068 → Q-075), sẵn sàng code PR-A/B/C.** Giai đoạn 1 chỉ thiết kế: chưa có dòng code, chưa có file SQL chạy được, chưa chạy lệnh ghi nào lên SQL Server (mọi lệnh ở mục 4.4 vẫn cần chủ dự án duyệt từng lệnh). Các mã BR-55 → BR-57, US-SUP-11, AC-SUP-11.x, AC-SUP-03.3, AC-POS-01.20 đã CONFIRMED. Q-072 (xem trước tác động) và nút "chọn cho mọi nhà máy của file" (Q-075) để bản sau (PR-D), không làm trong 3 PR đầu.

Nguồn yêu cầu: chủ dự án, 08/11/2026 (qua phiên điều phối). Quy tắc hiện hành bị chạm: BR-14, BR-15b, BR-05a, BR-06b, BR-07, BR-12c, BR-37, BR-51, BR-54. Non-goal (đặc tả 2.3) không bị chạm: không JRP, không gom chuyến, không AI, không BOM (mục 9).

## 1. Vì sao làm, làm gì

**Vấn đề:** Dữ liệu dùng thử chỉ có dự báo tháng 8 và 9/2026. Tháng 10 và 11 chưa có dòng nào nên 72 cặp (nhà máy, NL) đều hiện "Thiếu dự báo". Ngoài chuyện thiếu file, quy tắc hiện tại còn ba hạn chế:

1. Hệ thống tự chọn version mới nhất ≤ ngày chốt, **người dùng không chọn được** file nào là bản chốt.
2. Một version là chung cho mọi nhà máy; nhà máy đổi dự báo giữa tháng (ví dụ Bình Dương) chưa có cách nạp riêng. Còn tệ hơn, nạp file chỉ có một nhà máy với **cùng ngày lập** sẽ xóa dòng của các nhà máy khác (mục 2.3).
3. Chọn phiên bản theo **cặp** chứ không theo nhà máy: cặp vắng trong version mới thì lặng lẽ lấy số của version cũ hơn (mục 2.4).

**Làm gì (yêu cầu chủ dự án 08/11/2026):**
- Trong mục Nạp dữ liệu có khu "Dự báo" để chọn **file nào là file chốt** của dự báo hiện tại. Mặc định = file có ngày bản (VersionDate) mới nhất nhưng **không sau ngày chốt đang xem** (giữ giới hạn ≤ C của BR-14, đã xác nhận).
- Có thể chọn một file dự báo cũ làm file chốt thay mặc định.
- Trong tháng, một nhà máy được nạp thêm **file dự báo riêng**; file nạp mới nhất có nhà máy đó **thay cả nhà máy đó trong tháng** (NL không có trong file ấy coi như không có dự báo). Nhà máy khác giữ bản chốt của họ.

## 2. Khảo sát hiện trạng (đọc code và schema, ghi nguồn)

### 2.1 Luồng nạp Forecast

| Bước | Nơi | Điều đã đọc |
|---|---|---|
| Tên file → version | `server/src/modules/import/domain/forecast.ts` `forecastVersionFromFileName` | Tên phải dạng `Week NN YYYY … RM usages DDMMYYYY`; ngày cuối là `VersionDate`, `NN` là tuần |
| Tháng nhu cầu | `forecastPeriodMonth` | Mặc định tháng chứa ngày lập; người nạp đổi được bằng `YYYY-MM` (Q-007 của FE) |
| Đọc file | `infrastructure/parsers/forecast.parser.ts` | Ma trận NL × nhà máy: các cột nằm giữa cột B và cột "Total" đều là cột nhà máy. **Số cột nhà máy tùy ý**, nên một file chỉ có một cột nhà máy vẫn đọc được, không cần sửa parser. Ô rỗng không tạo dòng |
| Tra mã, kiểm | `resolveForecastRows` | Mã nhà máy/NL lạ → lỗi dòng, từ chối cả file (BR-21); trùng (nhà máy, NL) → lỗi; cặp ngoài Plant Items → cảnh báo, vẫn nạp |
| Ghi | `services/import-forecast.service.ts` → `tx.createBatch` rồi `tx.writeForecast` → `usp_Import_Forecast` | Một transaction: tạo `sys_Import_Batch` (`BatchType='FORECAST'`, `SnapshotDate = VersionDate`, `PeriodMonth`), ghi dòng, ghi cảnh báo, ghi `sys_Audit_Log` (`import.forecast`) |
| Quyền | `forecast-import.controller.ts` | `import.run` (PLANNER); phạm vi nhà máy phải `ALL` (`requireAllFactoriesScope`) |
| Giao diện | `client/src/imports/ForecastTab.tsx`, `HistoryTab.tsx` | Chọn file, tháng, Xem trước, Ghi. Không có chỗ nào liệt kê "các version đã nạp theo nhà máy" hay chọn bản chốt. Lịch sử nạp (`usp_Import_ListBatches`) liệt kê lần nạp theo file, không phân theo nhà máy |

### 2.2 Bảng `fact_Demand_Forecast` (`database/schema/PremixTrack_V3_Schema.sql` dòng 409 → 428)

Cột: `ForecastID, PeriodMonth, VersionDate, ForecastWeek, FactoryID, MaterialID, ForecastQtyKg, BatchID`. Ràng buộc: `UQ_Forecast_Key (PeriodMonth, VersionDate, FactoryID, MaterialID)`, `FK` tới nhà máy, NL, `sys_Import_Batch`, `CHECK` lượng ≥ 0, ngày đầu tháng, tuần 1 → 53. Chỉ mục `IX_Forecast_FacMat (FactoryID, MaterialID, PeriodMonth, VersionDate) INCLUDE (ForecastQtyKg)`.

Trả lời các câu hỏi của task:

- **File Forecast hiện phủ mọi nhà máy hay có nhà máy riêng?** Theo thiết kế và mock (PLAN-001 mục 2b): **một ma trận phủ mọi nhà máy** (mỗi nhà máy một cột). Không có khái niệm file riêng nhà máy; nhưng parser chấp nhận file một cột, nên "file riêng" chỉ khác ở nội dung, không cần đường nạp mới.
- **Nạp file mới cùng tháng và cùng VersionDate thì ghi đè hay thêm?** **Ghi đè theo (tháng, version)**: `usp_Import_Forecast` chạy `DELETE … WHERE PeriodMonth = @m AND VersionDate = @v` rồi chèn lại (AC-SUP-03.1). Khác `VersionDate` thì **thêm** một version mới, không đụng version cũ. Nạp lại đúng file (cùng checksum) chỉ được cảnh báo "đã nạp" ở bản xem trước (`findByChecksum`), vẫn ghi được.
- **BatchID dùng thế nào?** Mỗi dòng giữ `BatchID` của lần nạp đã ghi nó (FK tới `sys_Import_Batch`, để truy file gốc, người nạp, thời điểm). **Không** tham gia chọn version: việc chọn chỉ dựa vào `VersionDate`.
- **Điểm lỗi tiềm ẩn đã phát hiện (quan trọng):** vì `DELETE` theo (tháng, version) mà **không** theo nhà máy, nạp một file chỉ có nhà máy Bình Dương với **cùng ngày lập** như file toàn hệ thống sẽ **xóa dòng của mọi nhà máy khác** trong version đó. Hôm nay chưa xảy ra vì mọi file đều đủ nhà máy. Tính năng mới bắt buộc sửa chỗ này (BR-56).

### 2.3 Chọn dự báo ở module position

- Chỗ **duy nhất** đọc `fact_Demand_Forecast` để tính là `database/procedures/position/usp_Position_LoadSnapshot.sql` (tập kết quả số 2 "Pairs"): `OUTER APPLY (SELECT TOP (1) ForecastQtyKg, VersionDate … WHERE FactoryID, MaterialID = của cặp AND PeriodMonth = @MonthStart AND VersionDate <= @SnapshotDate ORDER BY VersionDate DESC)`. Tức là **chọn theo cặp**, phép chọn nằm **trong SQL** (BR-14 ghi nguồn "SQL").
- `sql-position.repository.ts` map thành `forecastMonthKg`, `forecastVersionDate` của từng cặp; `position-row.ts` chuyển vào hàng; domain `buildPosition` (`calculatePosition.ts`) dùng làm `demandMonthKg` khi không có số sửa tay (BR-05a).
- Mọi chỗ khác **không đọc bảng mà đi qua cùng đường này** (đúng G3): Bảng điều khiển, gợi ý lịch giao (`load-suggestion-bases.service.ts`), Danh sách cần mua, cảnh báo BR-12c ở Ngưỡng theo cặp (`upsert-threshold.service.ts` gọi `LoadPositionRowsService`), cột "Ngưỡng %" (BR-54, BR-37), cờ BR-51. **Sửa một chỗ, mọi chỗ tự đúng.**
- Cờ "Forecast mới hơn số sửa tay" (BR-05a): `isForecastNewer(effectiveDate, forecastVersionDate)` ở `demandOverride.ts`, so với `forecastVersionDate` của cặp. Giữ nguyên hàm; chỉ giá trị `forecastVersionDate` sẽ là của bản chốt theo nhà máy (mục 3.4).
- Giao diện: `PositionDetailBody.tsx` dòng 168 đã hiện "dự báo theo version ngày …" từ `forecastVersionDate`; chưa có nhãn "mặc định/đã chọn".

### 2.4 Khác biệt giữa quy tắc hiện tại và quy tắc đề xuất

| Tình huống | Hiện tại (BR-14, chọn theo **cặp**) | Đề xuất (BR-55, chọn theo **nhà máy**) |
|---|---|---|
| Version mới nhất có đủ mọi cặp | Dùng version mới nhất ≤ C | Như cũ |
| Version mới nhất **vắng** NL X của nhà máy F (ô rỗng) | Lấy số của version **cũ hơn** có NL X | NL X **không có dự báo** (khớp yêu cầu "NL vắng = không có dự báo") |
| Version chỉ có nhà máy F (file riêng) | Chỉ F có số mới; nhưng NL của F vắng trong file riêng vẫn lấy số bản cũ | F dùng file riêng; NL vắng = không có dự báo; nhà máy khác giữ bản của họ |
| Người dùng muốn dùng bản cũ | Không làm được | Chọn "file chốt" (mục 3.5) |
| Không có version nào ≤ C | "Thiếu dự báo" | Như cũ |

→ **Ảnh hưởng thật lên dữ liệu đã nạp:** chỉ có ở hàng "vắng NL X". Với tháng 8, 9/2026 hiện có, cần chạy một câu truy vấn đếm (mục 7, chỉ đọc, chờ chủ dự án duyệt) để biết có cặp nào đổi số không. Tôi **chưa chạy** (`NOT_RUN`).

## 3. Thiết kế quy tắc (đề xuất `BR-55` → `BR-57`, ghi ở `docs/domain/business-rules.md`)

### 3.1 Khái niệm

- **File chốt của (tháng M, nhà máy F)**: một version, nhận diện bằng `VersionDate`, mà các số dự báo của F trong M lấy từ đó.
- **Version của F trong M** = một `VersionDate` có **ít nhất một dòng** `fact_Demand_Forecast` với (M, F). File có cột F nhưng toàn ô rỗng không tạo dòng nên **không tính là version của F** (hạn chế đã biết, Q-075).

### 3.2 Quy tắc chọn (BR-55, thay BR-14 khi duyệt)

Với cặp (F, NL), ngày chốt C, tháng M = tháng của C:

1. **Lựa chọn của người dùng:** trong các dòng `cfg_Forecast_Selection` của (M, F) có `EffectiveDate ≤ C`, lấy dòng có `EffectiveDate` lớn nhất (bằng nhau: dòng thêm sau, `SelectionID` lớn nhất, như BR-05b). Nếu dòng đó là "về mặc định" (`VersionDate` rỗng) hoặc không có dòng nào → sang bước 2. Nếu có `VersionDate = V`: dùng V khi **V ≤ C** và V còn dòng của F trong M; ngược lại (V > C hoặc V không còn dòng) → sang bước 2 (giữ giới hạn ≤ C, xem Q-074).
2. **Mặc định:** V = `VersionDate` lớn nhất ≤ C trong số các version của F trong M. Hòa ngày là không thể xảy ra vì `UQ_Forecast_Key` cho một ngày lập một bộ dòng; hai file cùng ngày thì file nạp sau đã thay dòng của file trước (BR-56) nên "nạp sau cùng thắng" tự đúng.
3. **Số của cặp** = `ForecastQtyKg` của dòng (M, V, F, NL); không có dòng → không có dự báo (mức "Thiếu dự báo" như hiện nay). Không lấy sang version khác.
4. **Nguồn** ghi kèm kết quả: `SELECTED` (bước 1) hoặc `DEFAULT` (bước 2), cùng `VersionDate` đã dùng.

Hàm duy nhất: `selectForecast(...)` trong `server/src/modules/position/domain/forecastSelection.ts` (hàm thuần, ngày chốt là tham số, test đáp án tính tay, G3, G4). SQL chỉ trả dữ liệu thô: danh sách (nhà máy, version) có dòng, các dòng ≤ C, các dòng lựa chọn có `EffectiveDate ≤ C`; **không** còn `TOP (1) … ORDER BY` chọn version trong SQL. Màn Nạp dữ liệu hiện cột "Đang dùng" bằng chính hàm này (không tính lại ở SQL hay giao diện).

### 3.3 File riêng nhà máy (BR-56)

- Không thêm đường nạp mới: nạp qua `POST /imports/forecast` như hiện nay; file có cột nhà máy nào thì chỉ động tới nhà máy đó.
- `usp_Import_Forecast` đổi phạm vi xóa thành `(PeriodMonth, VersionDate, FactoryID ∈ các nhà máy có dòng trong file)`. Nạp lại đúng file của mình vẫn "thay" (AC-SUP-03.1 giữ nguyên), nhưng file riêng nhà máy cùng ngày lập **không** xóa nhà máy khác.
- Hệ quả đã tính: file Bình Dương mới nhất thay Bình Dương trong tháng (mặc định chọn nó khi `VersionDate` lớn nhất ≤ C); NL vắng trong file BD → không có dự báo ở BD; các nhà máy khác vẫn theo version của họ.
- Bản xem trước hiện thêm dòng "File này có nhà máy: BD; sẽ thay N dòng của BD trong version ngày D, không đụng nhà máy khác" (số do SP chỉ đọc trả, không tính ở SQL).

### 3.4 Hiệu lực của lựa chọn (BR-57)

- Lựa chọn **thêm dòng mới, không sửa/xóa** (cùng kiểu BR-05a/05b); "Về mặc định" cũng là một dòng mới (`VersionDate` rỗng). Có `EffectiveDate` nằm trong tháng M; mặc định = ngày chốt mới nhất lúc chọn, **không sau** max(ngày chốt mới nhất, ngày 1 của M) (cùng giới hạn BR-05b). Ngày chốt C < `EffectiveDate` nhìn lại bằng quy tắc mặc định hoặc lựa chọn trước đó → **xem lại các ngày chốt cũ không đổi số** vì lựa chọn mới.
- Chỉ có tác dụng khi tháng của C = M (vì M cũng là tháng của dự báo được tính).
- Mỗi lần chọn/về mặc định ghi `sys_Audit_Log` (`forecast.select`, `forecast.reset`) với JSON cũ/mới theo khung BR-53: `{"old":{"versionDate":…,"source":…},"new":{"versionDate":…,"source":…}}`. BR-53 hiện liệt kê 4 nhóm; thêm nhóm thứ 5 cần duyệt (Q-068).

### 3.5 Phân tích ảnh hưởng (xem lại ngày chốt cũ, C trước VersionDate mới nhất)

Ví dụ tháng 10/2026: DN và BD đều có version ngày 02/10 và 16/10 (toàn hệ thống); BD có thêm file riêng ngày 20/10.

| Ngày chốt C | DN dùng | BD dùng (mặc định) | Ghi chú |
|---|---|---|---|
| 01/10 | không có (Thiếu dự báo) | không có | không version ≤ C, giống hôm nay |
| 10/10 | 02/10 | 02/10 | |
| 18/10 | 16/10 | 16/10 | file riêng 20/10 chưa tới, **giữ giới hạn ≤ C** |
| 25/10 | 16/10 | 20/10 (NL vắng → không dự báo) | file riêng thay cả BD |

- **Ngày chốt cũ không đổi số khi nạp file mới có `VersionDate` > C** (hành vi hôm nay giữ nguyên). Chỉ đổi nếu nạp một file có `VersionDate` ≤ C (nạp bù file cũ), như BR-14 hiện nay.
- Chọn file chốt có `EffectiveDate` (mục 3.4) nên không đổi ngày chốt trước đó. Phương án thay thế đơn giản hơn (một dòng cho mỗi (M, F), ghi đè) làm mọi ngày chốt trong tháng đổi số khi chọn lại: Q-073.
- C nằm trước VersionDate của file đã chọn: lựa chọn bị bỏ qua cho ngày chốt đó (rơi về mặc định), giao diện nêu rõ (Q-074).
- BR-05a: số sửa tay vẫn thắng dự báo; chọn file cũ hơn có thể làm cờ "Forecast mới hơn số sửa tay" tắt hoặc bật theo `forecastVersionDate` của bản chốt: đúng với mục đích cờ.
- BR-06b, BR-07: "chưa có dự báo tháng" giờ tính theo nhà máy, nên cặp có NL vắng trong file thay thế dùng nhịp tháng trước như BR-06b/BR-07 (không đổi logic, đổi điều kiện đầu vào).
- BR-37, BR-51, BR-54, BR-12c, gợi ý, bảng điều khiển: dùng cùng `demandMonthKg` nên tự theo.

## 4. Thiết kế dữ liệu (bản nháp mô tả, **không tạo file SQL trong `database/`**)

### 4.1 Cách lưu "file chốt": bảng mới `dbo.cfg_Forecast_Selection` (khuyến nghị)

Lý do chọn bảng riêng thay vì cờ trên `sys_Import_Batch`: một lần nạp (batch) có thể phủ nhiều nhà máy nhưng việc chọn là theo (tháng, nhà máy); chọn có thời điểm hiệu lực và lịch sử; version có thể do nhiều batch ghi (file toàn hệ thống rồi file riêng cùng ngày, mục 3.3).

| Cột | Kiểu | Ràng buộc |
|---|---|---|
| `SelectionID` | `INT IDENTITY` | NOT NULL, `PK_cfg_Forecast_Selection` |
| `PeriodMonth` | `DATE` | NOT NULL, `CHK_cfg_Forecast_Selection_Month` (`DAY(PeriodMonth) = 1`) |
| `FactoryID` | `INT` | NOT NULL, `FK_cfg_Forecast_Selection_dim_Factory` |
| `VersionDate` | `DATE` | NULL (NULL = về mặc định) |
| `EffectiveDate` | `DATE` | NOT NULL, `CHK_cfg_Forecast_Selection_Effective` (nằm trong tháng M: `>= PeriodMonth AND < DATEADD(MONTH,1,PeriodMonth)`) |
| `Reason` | `NVARCHAR(200)` | NULL |
| `SelectedBy` | `INT` | NOT NULL, `FK_cfg_Forecast_Selection_sys_User` |
| `SelectedAt` | `DATETIME2(0)` | NOT NULL, `DF_cfg_Forecast_Selection_SelectedAt` = `SYSUTCDATETIME()` |

Đối chiếu 6 loại ràng buộc (`skill.md` mục 4): NOT NULL (đã nêu), PRIMARY KEY (`SelectionID`), FOREIGN KEY (nhà máy, người chọn), CHECK (hai ràng buộc trên), DEFAULT (`SelectedAt`). **UNIQUE: không đặt**, có chủ đích: bảng chỉ thêm dòng và cho phép nhiều dòng cùng (M, F, ngày hiệu lực), dòng sau thắng (cùng kiểu BR-05b) nên không có khóa tự nhiên. Không FK tới `fact_Demand_Forecast` (không có khóa (tháng, version) duy nhất); `usp_Forecast_SelectFinal` kiểm "version có dòng của F" bằng `THROW 50404`. Không thêm chỉ mục (bảng nhỏ, chưa có số đo; quy tắc `rules.md` "đo trước khi tối ưu").

Đổi schema phải qua skill `change-database`: migration `database/migrations/007_cfg_Forecast_Selection.sql`, sửa `database/schema/PremixTrack_V3_Schema.sql`, ERD, `database/baseline.json` (thêm 2 CHECK, 2 FK, 0 UNIQUE; G2). Không đổi bảng/cột sẵn có.

### 4.2 Stored procedure

| SP | Đổi/mới | Việc | Kết quả |
|---|---|---|---|
| `usp_Import_Forecast` | **đổi** | Xóa theo (tháng, version, nhà máy có trong `@Rows`) thay vì theo (tháng, version); giữ transaction, `TRY/CATCH`, `THROW` | `ReplacedRows`, `InsertedRows` (thêm `FactoryCount` để hiện ở kết quả) |
| `usp_Forecast_ListVersions` | mới | Chỉ đọc. Lọc `@PeriodMonth`, `@FactoryID`; tìm theo tên file/nhà máy; sắp xếp theo cột cho phép (CASE, không SQL động); phân trang `@Offset/@Limit` (tất cả, 10, 20, 50). Hai tập: `TotalItems`; các dòng (tháng, nhà máy, `VersionDate`, `ForecastWeek`, `BatchID` mới nhất ghi version-nhà máy này, tên file, người nạp, `ImportedAt`, `PairCount`, `TotalKg` là `COUNT/SUM` thô) | Không có cột "Đang dùng" (nhãn do domain) |
| `usp_Forecast_ListSelections` | mới | Chỉ đọc. Lịch sử chọn của (M, F) hoặc cả tháng: ai, khi nào, chọn version nào, từ ngày nào | |
| `usp_Forecast_SelectFinal` | mới | `@PeriodMonth, @FactoryID, @VersionDate (NULL = về mặc định), @EffectiveDate, @Reason, @UserID`. Transaction: kiểm có version đó cho (M, F) → `50404`; kiểm `EffectiveDate` trong tháng và không sau mức tối đa → `50400`; chèn 1 dòng | `SelectionID` |
| `usp_Position_LoadSnapshot` | **đổi** | Bỏ `OUTER APPLY` chọn version. Bỏ cột `ForecastQtyKg`, `ForecastVersionDate` khỏi tập "Pairs". **Thêm cuối** (giữ thứ tự 12 tập hiện có): tập 13 `ForecastVersions` (`FactoryID, VersionDate` có dòng trong M, ≤ C), tập 14 `ForecastRows` (`FactoryID, MaterialID, VersionDate, ForecastQtyKg` của cặp trong `#Pairs`, ≤ C), tập 15 `ForecastSelections` (mọi dòng chọn của M có `EffectiveDate ≤ C`, kèm tên người chọn, `SelectionID`) | Chỉ dữ liệu thô; khoảng 72 cặp × vài version, vài trăm dòng |

Lỗi nghiệp vụ chỉ bằng `THROW 50400/50404/50409` (G7). Không công thức `/ 30`, `ISNULL(…, 7)` (G3). Chạy bằng `sqlcmd -f 65001` (G1). Không dùng hàm riêng SQL Server 2022 (G10).

### 4.3 Interface (`ports.ts`)

Position (`server/src/modules/position/ports.ts`): `PositionPair` bỏ hai trường dự báo tự chọn sẵn; `PositionSnapshot` thêm `forecastVersions: { factoryId: number; versionDate: string }[]`, `forecastRows: { factoryId; materialId; versionDate; qtyKg }[]`, `forecastSelections: { selectionId; factoryId; versionDate: string | null; effectiveDate: string; selectedByName: string; selectedAt: string }[]`. `buildPosition` đầu vào vẫn nhận `forecastMonthKg`, `forecastVersionDate` cho từng cặp (do `selectForecast` điền ở service `position-row`), thêm `forecastSource: 'DEFAULT' | 'SELECTED' | null`.

Import (`server/src/modules/import/ports.ts`): thêm `ForecastVersionRepository` với `listVersions(query)`, `listSelections(query)`, `selectFinal(cmd)`; service mới `ListForecastVersionsService`, `SelectForecastFinalService`, `ListForecastSelectionsService`.

### 4.4 Lệnh cần chủ dự án duyệt chạy (chưa chạy)

Khi thiết kế được duyệt và code xong (mục 8), cần duyệt **từng lệnh**:

1. (Chỉ đọc) truy vấn kiểm tác động mục 7 trên `PremixTrack_V3`.
2. `run-sql.ps1` chạy `database/migrations/007_cfg_Forecast_Selection.sql` (tạo bảng).
3. `run-sql.ps1` chạy bốn file SP: `usp_Import_Forecast.sql` (đổi), `usp_Forecast_ListVersions.sql`, `usp_Forecast_ListSelections.sql`, `usp_Forecast_SelectFinal.sql`, `usp_Position_LoadSnapshot.sql` (đổi).
4. `npm run test:db` (ghi trong transaction rồi hoàn tác, G8).

## 5. Thiết kế giao diện và quyền

### 5.1 Quyền

Không thêm mã quyền mới:

| Việc | Mã | Ai |
|---|---|---|
| Xem bảng version dự báo, lịch sử chọn | `import.view` | ADMIN, PLANNER |
| Chọn file chốt, về mặc định, nạp file Forecast | `import.run` | PLANNER (ADMIN không có, theo Q2) |

Chọn file chốt ảnh hưởng số của mọi nhà máy nên cần phạm vi nhà máy `ALL` như nạp file (`requireAllFactoriesScope`); vai trò `ASSIGNED` (FACTORY) → 403. `docs/domain/roles-permissions.md` chỉ thêm ghi chú API vào hai dòng quyền hiện có. FACTORY không chọn được dù được sửa nhu cầu (khác BR-05a): xin xác nhận ở Q-071.

### 5.2 API (nằm dưới `/api/v1/imports/forecast`, bọc `ok(...)` như các route nạp)

| Route | Quyền | Việc |
|---|---|---|
| `GET /imports/forecast/versions?month&factoryId&search&sort&page&pageSize` | `import.view` | Bảng version theo (tháng, nhà máy), kèm `usage: 'SELECTED' \| 'DEFAULT' \| null` do `selectForecast` tính tại ngày chốt mới nhất (hoặc `asOf`) |
| `GET /imports/forecast/selections?month&factoryId` | `import.view` | Lịch sử chọn |
| `PUT /imports/forecast/selection` | `import.run` | Body `{ periodMonth, factoryId, versionDate \| null, effectiveDate?, reason? }`. 400 sai dữ liệu, 404 không có version đó, 409 nếu `versionDate` sau ngày chốt mới nhất mà không có cờ rõ ràng (Q-074), 403 |

### 5.3 Wireframe (văn bản) — tab "Dự báo" của Nạp dữ liệu

```
Nạp dữ liệu  [Master] [Bộ 5 file] [Dự báo] [Lịch sử nạp]

┌ Nạp file dự báo ────────────────────────────────────────────┐
│ [Chọn file…] [Tháng nhu cầu: 2026-11] [Xem trước] [Ghi]      │
│ (xem trước: "File có nhà máy BD → thay 36 dòng của BD ...")  │
└─────────────────────────────────────────────────────────────┘
┌ File dự báo đã nạp (đang xem theo ngày chốt 07/11/2026) ─────┐
│ Tháng [11/2026 ▾] Nhà máy [Tất cả ▾] 🔍 [__] Hiển thị [20 ▾] │
│ Tháng │ Nhà máy │ Ngày bản │ Ngày nạp │ Số cặp │ Tổng kg │ Đang dùng        │ Thao tác
│ 11/26 │ BD      │ 06/11    │ 07/11    │ 12     │ 41.200  │ Mặc định         │ [Chọn làm file chốt]
│ 11/26 │ BD      │ 02/11    │ 03/11    │ 12     │ 38.000  │ —                │ [Chọn làm file chốt]
│ 11/26 │ DN      │ 02/11    │ 03/11    │ 12     │ 52.000  │ Đã chọn (Q.Anh)  │ [Về mặc định]
└──────────────────────────────────────────────────────────────┘
Bấm [Chọn làm file chốt] → hộp xác nhận: "BD tháng 11/2026 sẽ dùng file ngày 02/11 từ ngày
07/11. Số dự báo của BD thay đổi từ ngày này. Tiếp tục?" [Hủy] [Xác nhận]
▸ Nhật ký chọn (mở/đóng): ai, khi nào, chọn gì, từ ngày nào.
```

Quy ước chung của dự án: bảng có phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm; i18n VI/EN; màu theo token thương hiệu. Dòng có `Ngày bản` > ngày chốt đang xem: nút "Chọn" tắt kèm giải thích "chưa tới ngày chốt này" (Q-074).

### 5.4 Hiện ở Vị thế và chi tiết cặp

`positionApi.ts` thêm `forecastSource`. Chi tiết cặp (`PositionDetailBody.tsx`) ghi: "Dự báo theo file ngày 02/11 (mặc định)" hoặc "(đã chọn)"; không có dự báo: "Thiếu dự báo" như hiện nay. Cột "Dự báo tháng" của bảng Vị thế giữ nguyên số; tooltip thêm nguồn. Không thêm cột mới (cột đã đủ nhiều, Q-064).

## 6. User story và câu hỏi mở

- `US-SUP-11` (chọn file chốt, 4 AC), `AC-SUP-03.3` (file riêng nhà máy), `AC-POS-01.20` (nhãn nguồn): xem `docs/chuyen-giao/USER-STORIES.md`; truy vết ở `TRUY-VET-AC.md` ghi "chưa code".
- Câu hỏi `Q-068` → `Q-075`: `docs/open-questions.md`. Tóm tắt các điểm chủ dự án cần quyết:
  1. **Q-068** Duyệt thay BR-14 bằng BR-55 → BR-57, kể cả việc chuyển chọn từ theo cặp sang theo nhà máy (mất "lấy số bản cũ khi ô trống").
  2. **Q-069** File riêng nhà máy cùng `VersionDate` với file toàn hệ thống: nạp sau thắng, hay chặn/cảnh báo hai bước?
  3. **Q-070** Cho phép chọn file chốt cho những tháng nào? (đề xuất: tháng của ngày chốt mới nhất và tháng sau, như BR-05b)
  4. **Q-071** Ai được chọn? (đề xuất: PLANNER, `import.run`)
  5. **Q-072** Có cần xem trước tác động (số cặp đổi mức, số cặp thiếu dự báo) trước khi xác nhận? (đề xuất: bản đầu chỉ hộp xác nhận, xem trước tác động để bản sau)
  6. **Q-073** Lựa chọn có ngày hiệu lực và chỉ-thêm (đề xuất) hay một dòng mỗi (tháng, nhà máy) ghi đè?
  7. **Q-074** File chọn có ngày bản sau ngày chốt đang xem: bỏ qua (đề xuất) hay cho áp dụng?
  8. **Q-075** File riêng nhà máy: tên file và định dạng giống file toàn hệ thống? Cột nhà máy toàn ô rỗng có nghĩa "xóa dự báo nhà máy này"? Có nút "chọn cho mọi nhà máy của file" không?

## 7. Kiểm tra tác động trên dữ liệu thật (đã chạy chỉ đọc 08/11/2026)

Phiên điều phối đã chạy câu truy vấn chỉ đọc dưới đây ngày 08/11/2026. Đếm số cặp mà quy tắc mới cho kết quả khác quy tắc cũ ở ngày chốt mới nhất (cặp vắng trong version mới nhất của nhà máy):

```sql
-- Chỉ đọc: cặp có số ở version cũ nhưng vắng ở version mới nhất của cùng nhà máy trong tháng
SELECT f.PeriodMonth, f.FactoryID, f.MaterialID, MAX(f.VersionDate) AS OldVersion
FROM dbo.fact_Demand_Forecast f
WHERE NOT EXISTS (SELECT 1 FROM dbo.fact_Demand_Forecast n
                  WHERE n.PeriodMonth = f.PeriodMonth AND n.FactoryID = f.FactoryID
                    AND n.MaterialID = f.MaterialID
                    AND n.VersionDate = (SELECT MAX(x.VersionDate) FROM dbo.fact_Demand_Forecast x
                                         WHERE x.PeriodMonth = f.PeriodMonth AND x.FactoryID = f.FactoryID))
GROUP BY f.PeriodMonth, f.FactoryID, f.MaterialID;
```

Kết quả rỗng nghĩa là quy tắc mới không đổi số nào của dữ liệu đã nạp.

## 8. Kế hoạch bước làm (SP → API → giao diện), dừng đối chiếu AC sau từng bước

Điều kiện bắt đầu code: chủ dự án đã duyệt gói này và chốt Q-068 → Q-075 (08/11/2026). Định nghĩa "sẵn sàng code" của `AGENTS.md`: Gói module M03 và M04 cập nhật khi duyệt (hiện ở trạng thái `PROPOSED`).

| PR | Nội dung | Phụ thuộc | AC |
|---|---|---|---|
| **PR-A** (SP) | Migration 007 + schema/ERD/baseline; sửa `usp_Import_Forecast` (xóa theo nhà máy); `usp_Forecast_ListVersions`, `usp_Forecast_ListSelections`, `usp_Forecast_SelectFinal`; đổi `usp_Position_LoadSnapshot` (3 tập mới). Test `db` (`withRollback`). **Cần duyệt chạy SQL** (mục 4.4) | Duyệt thiết kế | AC-SUP-03.3, AC-SUP-11.x (tầng SP) |
| **PR-B** (API, domain; làm xong, xem PR của nhánh `feat/du-bao-chot-api`) | `position/domain/forecastSelection.ts` + test đáp án tính tay; map 3 tập mới ở repository; `position-row` điền `forecastMonthKg/VersionDate/Source`; cập nhật `importSqlContract` và fixture; module import: repository, 3 service, controller, DTO, Swagger; audit `forecast.select/reset`; e2e quyền 401/403/400/404 | PR-A đã chạy lên DB | AC-SUP-11.x, AC-POS-01.20 (tầng API) |
| **PR-C** (giao diện) | Tab "Dự báo" (bảng, xác nhận, nhật ký), nhãn nguồn ở Vị thế/chi tiết, i18n VI/EN, test client | PR-B | AC-SUP-11.x, AC-POS-01.20 (tầng UI) |
| **FC-DROP-OLD-COLS** (ĐÃ LÀM ở PR "du-bao-don-cuoi" 08/11/2026, sau khi mã PR-A → PR-C chạy trên production; kết quả: SP không còn `OUTER APPLY` và hai cột, test hợp đồng đã đổi) | Xóa `OUTER APPLY` và hai cột chuyển tiếp `ForecastQtyKg`, `ForecastVersionDate` khỏi tập 2 của `usp_Position_LoadSnapshot` (PR-A giữ chúng để chạy SQL trước, deploy mã sau, không có cửa sổ lỗi); sửa test hợp đồng `AC-POS-01.20` ở `positionSqlContract` (khẳng định SP không còn `OUTER APPLY`) và `db/position.db.test.ts` | PR-A đã triển khai | AC-POS-01.20 (dọn) |
| PR-D (tùy chọn) | Xem trước tác động (Q-072), nút chọn cho cả file (Q-075) | PR-C và Q-072/Q-075 | theo Q |

Ước lượng: **3 PR bắt buộc** (A, B, C), thêm 1 PR tùy chọn. PR-A có thể tách đôi nếu muốn đưa sớm phần sửa lỗi xóa nhầm nhà máy (`usp_Import_Forecast`) vì nó độc lập với phần chọn file chốt. Mỗi PR chạy `verify-change`, ghi `NOT_RUN` cho chỗ chưa chạy được.

### 8.1 Kiểm thử phải có

- Domain: `selectForecast` — mặc định (version lớn nhất ≤ C), C trước mọi version, lựa chọn có hiệu lực, lựa chọn sau C bị bỏ, lựa chọn trỏ version không còn dòng, NL vắng trong file thay thế, ví dụ bảng mục 3.5 (đáp án tính tay).
- DB (`withRollback`, G8): nạp file riêng BD cùng ngày không xóa DN; nạp lại cùng file vẫn thay; `SelectFinal` 404 khi không có version, 400 ngoài tháng; `LoadSnapshot` trả 3 tập mới đúng thứ tự.
- API: 401, 403 (thiếu `import.run`, vai trò ASSIGNED), 400, 404; phân trang/sắp xếp/tìm.
- Giao diện: bảng, xác nhận, nhãn nguồn, tiếng Việt và tiếng Anh.
- Kiểm kiến trúc `architecture.test.ts`: `domain/` vẫn thuần; ngoại lệ import chéo module (mục 8.2).

### 8.2 Quyết định kỹ thuật cần biết

- Vị trí hàm: `position/domain` vì Vị thế là nơi tính (G3). Màn Nạp dữ liệu cần cùng hàm để hiện "Đang dùng"; service import gọi hàm thuần đó. Đây là một import chéo module (M03 hiện ghi "không import mã position"); tiền lệ: `master-data` đã gọi `LoadPositionRowsService` (BR-12c). Phương án khác: tạo module mới `forecast`. Tôi đề xuất phương án đầu để không thêm module ngoài F01 → F08.
- Bỏ `TOP (1)` khỏi SQL là chuyển phép chọn từ SQL sang domain. Việc này đúng G3 (BR-14 ghi nguồn "SQL" là ngoại lệ lịch sử) và đổi cần test hồi quy bằng `position-expected.json`.

## 9. Đối chiếu non-goal (đặc tả 2.3, G6)

Không JRP, không gom chuyến, không AI, không điều xe, không BOM. "File chốt" không phải kế hoạch cung ứng mới, chỉ chọn nguồn của đại lượng đã có (dự báo tháng). Không thêm vai trò, không thêm màn hình ngoài đặc tả: nằm trong F03 (Nạp dữ liệu) và hiện nhãn ở F04. Chỉ có một điểm chạm mơ hồ: "xem trước tác động" (Q-072) gần với mô phỏng; bản đầu **không làm**.

## 10. Rủi ro và cách hoàn tác

| Rủi ro | Giảm thiểu |
|---|---|
| Đổi thứ tự/ số tập kết quả của `LoadSnapshot` làm vỡ repository | Chỉ thêm tập ở cuối; test `importSqlContract` và `position.db.test.ts` kiểm số tập và tên cột |
| Đổi phép chọn làm số vị thế đổi bất ngờ | Mục 2.4, 7: chạy truy vấn kiểm trước; `position-expected.json` làm hồi quy |
| Lựa chọn trỏ version bị nạp lại thành rỗng | `selectForecast` rơi về mặc định; bảng hiện "Đang dùng: Mặc định" |
| Hai người cùng chọn | Dòng thêm sau thắng, nhật ký đủ; không có khóa lạc quan (Q-003 tương tự, chấp nhận) |
| Nạp riêng nhà máy ghi nhầm tháng | Xem trước nêu rõ tháng và nhà máy sẽ bị thay; hộp xác nhận hai bước nếu Q-069 chọn "cảnh báo" |
| Chưa có quyền chạy SQL | Soạn sẵn lệnh, chủ dự án chạy (mục 4.4) |

**Hoàn tác:** (1) Người dùng bấm "Về mặc định" cho từng (tháng, nhà máy): không mất dữ liệu nào. (2) Revert PR giao diện/API là đủ để về lại giao diện cũ khi chưa đổi SP. (3) Đổi SP: chạy lại phiên bản SP cũ từ git (`CREATE OR ALTER`); bảng `cfg_Forecast_Selection` để nguyên hoặc `DROP TABLE` (chỉ chứa lựa chọn, không chứa dự báo). Phép xóa theo nhà máy của `usp_Import_Forecast` không xóa nhiều hơn bản cũ, nên không cần khôi phục dữ liệu dự báo.

## 11. Kiểm tra đã chạy ở giai đoạn này

Chỉ viết tài liệu. `npm test` ở `server/`: xem mô tả PR. Không chạy lệnh SQL nào (`NOT_RUN`: truy vấn mục 7, mọi script mục 4.4). Không đổi `docs/tien-do.md` (theo yêu cầu của phiên điều phối).

**Kết quả (điều phối chạy 08/11/2026, chỉ đọc):** 0 cặp đổi số trên dữ liệu đã nạp lúc đó (tháng 8: 1 version; tháng 9: 4 version, 66 cặp mỗi version), nên quy tắc theo nhà máy không làm đổi số nào của dữ liệu cũ. Sau đó chủ dự án nạp thêm dự báo tháng 10 (5 version: 02/10, 09/10, 16/10, 23/10, 30/10) và tháng 11 (06/11), đủ 6 nhà máy; truy vấn này chưa chạy lại trên các tháng mới.

## 12. Quyết định đã chốt (chủ dự án, 08/11/2026, đồng ý toàn bộ đề xuất)

Q-068 thay BR-14 bằng BR-55 → BR-57, chọn theo nhà máy. Q-069 nạp sau thắng, chỉ thay nhà máy có trong file. Q-070 chọn cho tháng của ngày chốt mới nhất và tháng sau, không cho tháng đã qua. Q-071 `import.run` (PLANNER), phạm vi ALL. Q-072 xem trước tác động để bản sau. Q-073 chỉ thêm kèm ngày hiệu lực. Q-074 giữ giới hạn ≤ C, bỏ qua lựa chọn khi file sau ngày chốt. Q-075 định dạng như file toàn hệ thống, cột nhà máy toàn ô rỗng không xóa dự báo, chưa làm nút "chọn cho cả file".
