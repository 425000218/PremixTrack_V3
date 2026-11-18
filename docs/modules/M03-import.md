# M03 — `import` (F03 Nạp dữ liệu)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** F03a (nạp Master) và F03b (bộ 5 file ngày chốt, Forecast, lịch sử nạp; bước 5, 26/10/2026) đã code. Nguồn: đặc tả 5.3, 8.3, 8.4.

## 1. Story và AC
SUP-01, SUP-03, SUP-04, SUP-08 (`ĐÃ CÓ`), SUP-12 (14/11/2026, tải lại và xem file gốc). AC: `AC-SUP-01.1 → .3`, `AC-SUP-03.1, .2`, `AC-SUP-04.1 → .4`, **`AC-SUP-04.5 → .15` (B1 kéo thả, B3 lấy từ ERP; `ĐÃ DUYỆT 17/11/2026`, mục 12)**, **`AC-SUP-04.16 → .23` (B2 quét thư mục ngày; `ĐÃ DUYỆT 17/11/2026`, mục 13)**, **`AC-SUP-04.24 → .31` (B3b chọn nguồn ERP và chi tiết kết nối; `ĐÃ DUYỆT 18/11/2026`, mục 14)**, **`AC-SUP-04.32 → .39` (B3c Cloudflare Access Service Token; `ĐÃ DUYỆT 18/11/2026`, mục 16)**, `AC-SUP-08.1 → .3`, `AC-SUP-12.1 → .6`.

## 2. Flow
UF-06 (Master), UF-07 (Forecast), UF-02 (bộ 5 file, đặc tả 6.3), UF-11b (nạp bù).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Xem trước Master (`POST /imports/master-data/preview`, đã có) | file `.xlsx` ≤ 20 MB | Đọc, kiểm sheet, cột, dòng; không ghi | 200 + số dòng, lỗi; 400 file sai; 413 quá cỡ; 403 |
| Ghi Master (`POST /imports/master-data`, đã có) | file | BR-31, BR-31a; một transaction; khóa nạp song song; lưu file gốc theo SHA-256 | 201 số đếm; 400 lỗi file hoặc dòng; 409 (mã kho thuộc nhà máy khác); 403 (thiếu `import.run` hoặc phạm vi không phải `ALL`) |
| Xem trước bộ 5 file `PROPOSED` (`POST /imports/daily-set/preview`) | 5 file | BR-15e (C = D−1), BR-17 (đủ 5), BR-21, BR-22, BR-22a; báo nạp bù BR-38 | 200 (thiếu file, cột, lỗi dòng nằm trong thân: `canCommit=false`, `setErrors`, `errors`, như xem trước Master; chủ dự án chốt "giữ như FE" 26/10/2026); 400 file không phải .xlsx; 403 |
| Ghi bộ 5 file `PROPOSED` (`POST /imports/daily-set`) | 5 file, `confirmBackfill` | Server đọc, kiểm lại; một transaction: mỗi file một lần nạp, ghi theo 8.3, kiểm chéo BR-15d ghi cảnh báo, lưu file gốc | 201; 400; 409 nạp bù thiếu `confirmBackfill = true` (BR-38) hoặc SP báo xung đột; lỗi giữa chừng → hoàn tác toàn bộ |
| Xem trước, ghi Forecast `PROPOSED` (`POST /imports/forecast/preview`, `POST /imports/forecast`) | file RM Usage, tháng nhu cầu | BR-14, BR-15b: một file = một version, nạp lại cùng version thì thay; mã NM, NL phải có trong Master | 200/201; 400 lỗi dòng; 403 |
| Lịch sử nạp `PROPOSED` (`GET /imports`, `GET /imports/:batch`) | page, pageSize, sort, loại file, ngày chốt, người nạp | `usp_Import_ListBatches`, `usp_Import_ListIssues` | 200 + meta; 403 (`import.view`); 404 |
| Tải lại file gốc (`GET /imports/:batch/file`, US-SUP-12) | số lần nạp | Đầu lần nạp + `FileChecksum` từ `usp_Import_ListIssues`; tìm file `<loại>/<BatchID>_<tên>` → `_tmp/<sha>.xlsx` → `<sha>.xlsx` (file cũ) | 200 file .xlsx (Content-Disposition `filename*` UTF-8); 404 (không có lần nạp / file không còn); 401, 403 |
| Xem nội dung file (`GET /imports/:batch/content`, US-SUP-12) | sheet, search, page, pageSize | Đọc bằng `xlsx` (giá trị thô, không công thức), tiêu đề = dòng có dữ liệu đầu, bỏ dòng trống, tìm và cắt trang ở Service (file, không phải bảng CSDL) | 200 + meta; 400; 404; 401, 403 |

## 4. SP và migration
F03a: kiểu `Master{Plant,Item,PlantItem,Vendor}List`; `usp_Import_MasterData`, `usp_Import_FindByChecksum`. F03b (bước 5, **soạn xong, chờ chủ dự án chạy lên DB**): 9 kiểu TVP `Import{Soh,Movement,PoPending,NewSupplier,PoReceipt,Transfer,Forecast,QualityIssue,ReceiptNumber}List`; ghi: `usp_Import_CreateBatch`, `usp_Import_OnHand`, `usp_Import_Movement`, `usp_Import_PoPending`, `usp_Import_PoReceipt`, `usp_Import_Transfer`, `usp_Import_Forecast` (nhận TVP), `usp_Import_WriteQualityIssues`; đọc: `usp_Import_GetReference`, `usp_Import_LookupReceipts`, `usp_Import_GetLatest`, `usp_Import_GetPreviousMovement`, `usp_Import_GetReceiptsBetween`, `usp_Import_ListBatches`, `usp_Import_ListIssues`. **Lưu file gốc (quyết định 14/11/2026, thay plan TASK-B04 F9, US-SUP-12):** trước SP lưu tạm `<IMPORT_RAW_DIR>/<BatchType>/_tmp/<SHA-256>.xlsx` (lỗi → dừng, chưa đụng CSDL); SP trả BatchID thì đổi tên sang `<BatchType>/<BatchID>_<safeFileName(tên gốc)>` như bản FE (file tạm đã bị lần nạp khác lấy → ghi lại từ bộ nhớ); đổi tên lỗi → log cảnh báo, lần nạp vẫn thành công. `usp_Import_ListIssues` tập (1) thêm cột `FileChecksum` (chỉ đọc, chờ chủ dự án chạy). Bộ 5 file: Service mở MỘT transaction (`ProcedureService.withTransaction`) rồi gọi lần lượt các SP. Không đổi schema.

## 5. Quyền và phạm vi nhà máy
`import.view` (ADMIN, PLANNER; cũng là quyền tải lại, xem file gốc US-SUP-12, Q-078), `import.run` (PLANNER sau bước 5a; ADMIN bỏ). Nạp cần phạm vi nhà máy `ALL` (vai trò `ASSIGNED` → 403, F7). Phạm vi mặc định từ chối khi không xác định (G5).

## 6. Danh sách (GV-08)
Lịch sử nạp (lọc loại file, ngày chốt, người nạp; tìm; sắp xếp; phân trang), cảnh báo của một lần nạp. Bảng lỗi xem trước: phân trang, sắp xếp, lọc sheet, tìm ở trình duyệt (đã có cho Master).

## 7. Audit
Mỗi lần nạp (loại, ngày chốt, số dòng, kết quả; `import.master` đã có), kể cả bị từ chối (FAILURE). Không ghi nội dung file. Tải lại, xem nội dung file (US-SUP-12) là thao tác chỉ đọc, không ghi nhật ký (như bản FE TASK-046).

## 8. Swagger
Đã có 2 đường dẫn POST multipart của Master (cần Bearer). Bước 5 thêm các đường dẫn ở mục 3.

## 9. Test phải có
Domain: `dailySet`, `forecast`, `poReceipt`, `qualityChecks`, `rowIssue`, `transfer` (hiện chưa có test: viết khi làm bước 5, đáp án tính tay); `dates` đã có (`importDates`). Parser: workbook ảo dựng trong code, không dùng file thật. API: 401/403, 400 thiếu cột, 409 nạp bù. CSDL (`withRollback`): một transaction hoàn tác khi lỗi giữa chừng, nạp lại cùng ngày không nhân đôi, nạp TO lần hai cập nhật (AC-03.10). Đo thời gian nạp ≤ 20 giây (Q-019) khi có bộ file thật.

## 10. Phụ thuộc
`auth`. Dữ liệu: ghi các bảng mà `position`, `blocks` (SOH), `delivery-plan` (PO, phiếu nhận), `transfer`, `data-freshness` đọc. Không import mã `position`.

## 11. Đề xuất TASK-du-bao-chot (ĐÃ DUYỆT 08/11/2026, Q-068 → Q-075; sẵn sàng code PR-A/B/C)
Đã được chủ dự án duyệt (Q-068 → Q-075). **Đã code (PR-B):** `controllers/forecast-version.controller.ts`, `services/forecast-version.services.ts`, `domain/forecastSelectionRules.ts`, `repositories/sql-forecast-version.repository.ts`; `usage` tính bằng `position/domain/forecastSelection.ts` (import chéo module có chủ đích, được `architecture.test.ts` kiểm). Lỗi: 400 (tháng không được chọn, ngày hiệu lực, trường sai), 404 (nhà máy / version), 409 (về mặc định khi đang mặc định; file có ngày bản sau ngày chốt mới nhất). Chi tiết: `docs/plans/TASK-du-bao-chot-plan.md`. Story/AC: `US-SUP-11` (`AC-SUP-11.1 → .6`), `AC-SUP-03.3`. BR: `BR-55`, `BR-56`, `BR-57` (thay BR-14 khi duyệt).

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Ghi Forecast (đổi) | file RM Usage, có thể chỉ một nhà máy | BR-56: xóa theo (tháng, ngày lập, nhà máy trong file), không xóa nhà máy khác | 201 (thêm `factoryCount`); 400; 403 |
| Danh sách file dự báo `GET /imports/forecast/versions` | month, factoryId, search, sort, page, pageSize | `usp_Forecast_ListVersions`; cột "Đang dùng" do `selectForecast` (hàm thuần ở `position/domain`) tại ngày chốt mới nhất | 200 + meta; 403 (`import.view`) |
| Lịch sử chọn `GET /imports/forecast/selections` | month, factoryId | `usp_Forecast_ListSelections` | 200; 403 |
| Chọn / về mặc định `PUT /imports/forecast/selection` | periodMonth, factoryId, versionDate hoặc null, effectiveDate?, reason? | BR-55, BR-57; `usp_Forecast_SelectFinal` (một transaction; 404 không có version, 400 ngày ngoài tháng); audit `forecast.select`, `forecast.reset` (JSON cũ/mới, BR-53) | 200; 400; 403 (`import.run`, phạm vi ALL); 404 |

SP mới/đổi: `usp_Forecast_PreviewReplace` (08/11/2026, Q-077: xem trước nêu nhà máy trong file và số dòng sẽ thay, AC-SUP-03.4), `usp_Import_Forecast` (đổi), `usp_Forecast_ListVersions`, `usp_Forecast_ListSelections`, `usp_Forecast_SelectFinal`; bảng `cfg_Forecast_Selection` (migration 007, chưa tạo). Quyền: `import.view`, `import.run`, không thêm mã. Lệnh SQL cần chủ dự án duyệt chạy: plan mục 4.4.

## 12. Đề xuất B1 kéo thả, B3 lấy bộ file từ ERP giả lập (`ĐÃ DUYỆT 17/11/2026`; Q-090 → Q-094 `CONFIRMED`)
Story/AC: `US-SUP-04`, `AC-SUP-04.5 → .15`. BR: BR-15, BR-15d, BR-15e, BR-17, BR-21, BR-22, BR-38; US-SUP-12 (lưu file gốc). Quyền: `import.run` (phạm vi `ALL`), không thêm mã quyền. Flow: UF-02 (bước nhận file đổi nguồn, các bước sau giữ nguyên). Ngoài phạm vi: quét thư mục `ddmmyy` (B2); nạp Master, Forecast từ ERP (Q-093).

**B1 (chỉ `client/`):** vùng thả file dùng chung cho tab Master, Forecast, Bộ 5 file; sự kiện HTML5, gọi cùng hàm `onPick` hiện có (AC-SUP-04.5 → .7). Không đổi API, SP.

**B3 — I-P-O (HTTP, đề xuất):**
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Trạng thái kết nối `GET /imports/erp/status` | không | Có `ERP_BASE_URL`, `ERP_API_KEY` hợp lệ không; (tùy chọn) gọi `GET /health` | 200 `{configured, reachable, host}` (không lộ khóa, không lộ đường dẫn đầy đủ); 401, 403 |
| Xem trước từ ERP `POST /imports/erp/daily-set/preview` | body `{date}` (YYYY-MM-DD) | `ErpExportClient` (infrastructure, `fetch` của Node) gọi `GET exports?date=`, rồi `exports/file?date=&type=` từng loại; kiểm kích thước, SHA-256, timeout; trả danh sách file dạng `UploadedFileLike` cho **cùng `PreviewDailySetService`** | 200 như xem trước bộ 5 file (kèm `erpFiles[{type,fileName,size,sha256}]`); 400 ngày sai; 413; 424 (mã `ERP_*`); 401, 403 |
| Ghi từ ERP `POST /imports/erp/daily-set` | body `{date, confirmBackfill, checksums}` | Tải lại bộ file; so SHA-256 với `checksums` (lệch → 409, Q-094); đưa vào **cùng `ImportDailySetService`** (không có đường ghi riêng) | 201 như `POST /imports/daily-set`; 400; 409 (nạp bù thiếu xác nhận, ERP đã đổi); 413; 424 (mã `ERP_*`); 401, 403 |

**Kiến trúc:** Controller `erp-import.controller.ts` + DTO (`date`, `checksums`; không nhận URL) → Service `erp-daily-set.service.ts` (ghép ERP và service nạp có sẵn; phụ thuộc interface `ErpExportPort` ở `ports.ts`) → `infrastructure/erp-export-client.ts` (HTTP). `domain/` chỉ thêm hàm thuần kiểm danh sách loại file ERP trả (đủ 5, không lặp), không import hạ tầng. Không đổi SP, không đổi schema (nhật ký thêm `source: 'ERP_API'` trong JSON chi tiết). Lỗi dùng `src/common/errors.ts`; phản hồi lỗi chung, không kèm thân phản hồi của ERP.

**Cấu hình (`.env.example`, giá trị mẫu):** `ERP_BASE_URL=http://localhost:4100`, `ERP_API_KEY=` (trống/mẫu), `ERP_TIMEOUT_MS=15000`. Không có ô link, không `ERP_ALLOWED_HOSTS` (Q-090). Khóa không vào log, nhật ký, Swagger, giao diện.

**Bảo mật (chống SSRF, G5):** host cố định từ cấu hình; client chỉ gửi ngày và loại; `redirect: 'manual'`; `AbortSignal.timeout`; đếm byte khi đọc thân, ngắt khi > 20 MB; chỉ `http(s)`; không lộ lỗi nội bộ.

**Đã code (17/11/2026):** B1: `client/src/imports/DropZone.tsx`, `dropLogic.ts`; B3: `domain/erpExports.ts`, `infrastructure/erp-export-client.ts`, `services/erp-daily-set.service.ts`, `controllers/erp-import.controller.ts`, `dto/erp-import.dto.ts`, giao diện `ErpPullCard.tsx`. Lỗi 413 và **424** (`FailedDependencyError`, mã chi tiết `ERP_*`, `FOLDER_UNAVAILABLE`; sửa 18/11/2026, trước đây 502/503/504, lý do Cloudflare thay phản hồi 5xx bằng trang HTML) ở `common/errors.ts`. Test: `unit/importDropZone.test.ts`, `unit/erpExportClient.test.ts`, `unit/erpDailySetService.test.ts`, mục "B3" của `e2e/daily-set-import.e2e.test.ts`.

**Test phải có (tên ca mang mã AC):** `AC-SUP-04.10`: host lạ trong `date`/`type` bị từ chối, redirect (kể cả cùng host) → lỗi, không gọi lần hai; `AC-SUP-04.11`: khóa có ở header đi, không ở phản hồi/lỗi/log; `AC-SUP-04.12`: quá 20 MB (cả khi `Content-Length` nói dối), timeout, 5xx, sai SHA-256, thân không phải xlsx; `AC-SUP-04.13`: thiếu loại; `AC-SUP-04.9`: ghi đi qua `ImportDailySetService` (spy) và lệch checksum → 409; `AC-SUP-04.14`: 401/403. Server ERP giả dựng bằng `http.createServer` trong test; thử thêm với MOCK_SV chạy local nếu có. Giao diện: ca logic thuần cho nhận file thả (đuôi, cỡ, một/nhiều file); đo 375/768/1280, Sáng/Tối, VI/EN.

## 13. Đề xuất B2 quét thư mục ngày `<ddmmyy>` ở máy chủ (`ĐÃ DUYỆT 17/11/2026`; Q-098, Q-099 `CONFIRMED`)
Story/AC: `US-SUP-04`, `AC-SUP-04.16 → .23`. BR: BR-15, BR-15d, BR-15e, BR-17, BR-21, BR-22, BR-38; US-SUP-12 (không đụng thư mục lưu file gốc). Quyền: `import.run` (phạm vi `ALL`), không thêm mã quyền. Hướng do chủ dự án chọn 17/11/2026: thư mục ở máy chủ, không dùng File System Access API. Không đổi SP, schema.

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Danh sách ngày `GET /imports/folder/dates` | không | Đọc `IMPORT_RAW_DIR`, giữ thư mục tên đúng 6 chữ số hợp lệ `ddmmyy`, đếm file .xlsx nhận diện loại; 60 ngày mới nhất | 200 `[{date, folder, fileCount}]`; 401, 403; 424 `FOLDER_UNAVAILABLE` gốc không đọc được |
| Xem trước `POST /imports/folder/daily-set/preview` | body `{date}` (YYYY-MM-DD) | Đổi `ddmmyy`; `realpath` trong gốc; chỉ file thường `.xlsx` ≤ 20 MB, chữ ký ZIP; nhận diện loại theo tên; đưa vào **cùng `PreviewDailySetService`** | 200 như xem trước bộ 5 file + `folder.files`, `folder.ignored`; 400 ngày sai; 404 chưa có thư mục; 401, 403; 424 `FOLDER_UNAVAILABLE` |
| Ghi `POST /imports/folder/daily-set` | `{date, confirmBackfill, checksums}` | Đọc lại thư mục, so SHA-256 (lệch → 409), đưa vào **cùng `ImportDailySetService`**; nhật ký nguồn `FOLDER` | 201 như `POST /imports/daily-set`; 400; 404; 409 (nạp bù, thư mục đã đổi); 401, 403 |

**Kiến trúc:** Controller `folder-import.controller.ts` + DTO (`date`, `checksums`; không nhận đường dẫn) → Service `folder-daily-set.service.ts` → cổng `DailySetFolderPort` (`ports.ts`) → `infrastructure/local-daily-folder.ts` (`fs/promises`, `realpath`, `lstat`). Phần "ghép bộ file nguồn → xem trước / ghi, so checksum" của B3 (`erp-daily-set.service.ts`) tách thành hàm dùng chung cho hai nguồn, không đổi hành vi B3 (test B3 giữ nguyên). `domain/` chỉ thêm hàm thuần: đổi `YYYY-MM-DD` ↔ `ddmmyy`, kiểm tên thư mục, chọn file hợp lệ. Giới hạn cỡ, chữ ký ZIP dùng lại `hasZipSignature`, `MAX_UPLOAD_BYTES`.

**Cấu hình:** không thêm biến (dùng `IMPORT_RAW_DIR`, Q-098). Production: người vận hành chép file vào `/opt/DataImport_premixtrack_v3/imports/<ddmmyy>/` (container đọc ở `/app/storage_data/imports/<ddmmyy>/`, chủ 1001:1001 hoặc đọc được bởi uid 1001).

**Đã code (17/11/2026):** B2: `domain/dailyFolder.ts`, `infrastructure/local-daily-folder.ts`, `services/folder-daily-set.service.ts`, `services/daily-set-source.ts` (so checksum dùng chung với B3), `controllers/folder-import.controller.ts`, `dto/folder-import.dto.ts`, giao diện `FolderPullCard.tsx`. Test: `unit/localDailyFolder.test.ts`, `unit/folderDailySetService.test.ts`, `unit/folderPullUi.test.ts`, mục "B2" của `e2e/daily-set-import.e2e.test.ts`.

**Test phải có (tên ca mang mã AC):** `AC-SUP-04.18`: `..`, đường dẫn tuyệt đối, thư mục ngày là symlink ra ngoài, file symlink (dùng thư mục tạm của test; ca symlink bỏ qua khi hệ điều hành không cho tạo); `AC-SUP-04.19`: file lạ, `~$`, `.xls`, quá 20 MB, không phải ZIP, hai file cùng loại; `AC-SUP-04.20`: thiếu thư mục (404), thiếu loại, ngày sai, gốc không đọc được; `AC-SUP-04.17`: ghi đi qua `ImportDailySetService`, checksum lệch → 409; `AC-SUP-04.21`: 401/403 trước mọi lần đọc đĩa; `AC-SUP-04.22`: sau xem trước và ghi, thư mục ngày không đổi (liệt kê, kích thước, thời gian sửa), thư mục `ONHAND/`, `_tmp/` không vào danh sách. Giao diện: logic thuần; đo 375/768/1280, Sáng/Tối, VI/EN.

## 14. Đề xuất B3b chọn nguồn ERP từ danh sách và "Chi tiết kết nối" (`ĐÃ DUYỆT 18/11/2026`; Q-101 → Q-103 `CONFIRMED`)
Story/AC: `US-SUP-04`, `AC-SUP-04.24 → .31` (`.29` sửa `AC-SUP-04.11`). BR: như B3 (mục 12). Quyền: `import.run` (phạm vi `ALL`) cho lấy và nạp; `system-config.edit` (ADMIN) cho "Chi tiết kết nối" (Q-101: chưa có `system-config.view`, không thêm mã). Không đổi SP, schema.

**Giao hai bước (Q-103):** (a) chi tiết kết nối với nguồn mặc định duy nhất; (b) nhiều nguồn + ô chọn. Một PR, hai commit theo thứ tự (a) rồi (b); cắt (b) nếu không kịp đóng băng 20/11.

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Trạng thái `GET /imports/erp/status` (đổi) | không | Liệt kê nguồn hợp lệ, `/health` từng nguồn (song song, timeout) | 200 `{configured, defaultSourceId, sources:[{id,label,host,reachable}]}`; 401, 403 |
| Xem trước `POST /imports/erp/daily-set/preview` (thêm `sourceId?`) | `{date, sourceId?}` | Tra nguồn theo id (không có → 400 trước khi gọi); `ErpExportClient` của nguồn đó; ghi nhật ký lời gọi | 200 như B3; thêm `connection` **chỉ khi** người gọi có `system-config.edit` |
| Ghi `POST /imports/erp/daily-set` (thêm `sourceId?`) | `{date, sourceId?, checksums, confirmBackfill?}` | như B3, cùng nguồn của lần xem trước | 201 như B3; thêm `connection` khi có quyền; 400 (id lạ), 409 |

`connection` = `{sourceId, label, baseUrl, calls:[{method, path, status, ms, size, sha256?}]}`; `path` gồm query; không header, khóa, thân phản hồi.

**Kiến trúc:**
- `config/configuration.ts`: `erp` thành `{sources: ErpSourceConfig[], timeoutMs}` (id, label, baseUrl, apiKey); đọc `ERP_SOURCES`, `ERP_SOURCE_<ID>_*`, tương thích `ERP_BASE_URL`/`ERP_API_KEY`. Hàm thuần `normalizeErpBaseUrl` dùng lại.
- Cổng `ErpExportPort` nhận `sourceId` và một bộ ghi lời gọi (`ErpCallLog`); `ErpExportClient` đổi thành một client mỗi nguồn (`ErpSourceRegistry` giữ bản đồ id → client). Khóa chỉ nằm trong client của nguồn đó.
- `ErpDailySetService`: tra nguồn, truyền `ErpCallLog`, gắn `connection` khi `user.permissions` có `system-config.edit`; nhật ký `source: 'ERP_API'` + `sourceId`.
- Giao diện: `ErpPullCard` thêm ô chọn nguồn; mục gập `ErpConnectionDetails` (hiện khi phản hồi có `connection`).

**Cấu hình (`.env.example`):** thêm mẫu `ERP_SOURCES`, `ERP_SOURCE_<ID>_LABEL/_URL/_KEY` (khóa để trống). Production: cần sửa `.env`; khóa không vào repo.

**Đã code (18/11/2026):** (a) `ErpCallRecord`, `ErpConnection`, `ERP_CONNECTION_PERMISSION` ở `domain/erpExports.ts`; nhật ký lời gọi trong `infrastructure/erp-export-client.ts`; `connection` ở `services/erp-daily-set.service.ts`; giao diện `ErpConnectionDetails.tsx`. (b) `parseErpSources` ở `config/configuration.ts`; `ErpSourceRegistry` (cổng `ErpSourcesPort`); `sourceId` ở DTO, service, controller; nhật ký `sourceId`; ô chọn nguồn ở `ErpPullCard.tsx`. Mẫu `.env`, demo mất kết nối: `docs/operations/erp-nguon.md`. Test: `unit/erpSources.test.ts`, `unit/erpConnectionUi.test.ts`, các mục B3b của `unit/erpExportClient.test.ts`, `unit/erpDailySetService.test.ts`, `e2e/daily-set-import.e2e.test.ts`.

**Test phải có (tên ca mang mã AC):** `AC-SUP-04.24` (đọc `.env` nhiều nguồn, bỏ nguồn sai, tương thích biến cũ, tối đa 5, trùng id); `AC-SUP-04.25` (`sourceId` lạ → 400 chưa gọi ra ngoài, khóa của A không tới B qua hai server giả, redirect, quá cỡ, timeout áp từng nguồn; body có `url`/`key` → 400); `AC-SUP-04.27` (thiếu `system-config.edit` → không có trường `connection`; ADMIN có); `AC-SUP-04.28` (đường dẫn đầy đủ kèm query, mã, ms, kích thước, SHA-256; không có khóa/header trong JSON phản hồi, quét chuỗi khóa thử); `AC-SUP-04.30` (nhật ký có `sourceId`, không URL/khóa); `AC-SUP-04.29` (không lộ URL cho PLANNER ở mọi trường của `status` và lỗi). Giao diện: logic thuần; đo 375/768/1280, Sáng/Tối, VI/EN.

## 15. Sửa 18/11/2026: lỗi nguồn ngoài là 424, không 5xx (production `80f53e8`)
Site đi qua Cloudflare Tunnel; khi ERP không kết nối được, máy gốc trả 502 nhưng Cloudflare thay bằng trang HTML "502: Bad gateway", client không đọc được JSON và hiện "Không gọi được API (HTTP 502)". Sửa `AC-SUP-04.12` và `AC-SUP-04.20` (đã duyệt): mọi lỗi do nguồn ngoài (ERP, thư mục nạp) là **424 Failed Dependency**, thân JSON, thông báo chung, mã chi tiết ổn định: `ERP_NOT_CONFIGURED`, `ERP_UNREACHABLE`, `ERP_TIMEOUT`, `ERP_BAD_RESPONSE`, `ERP_AUTH_REJECTED`, `FOLDER_UNAVAILABLE`. 413 giữ nguyên. `FailedDependencyError` thay `BadGatewayError`, `GatewayTimeoutError`, `ServiceUnavailableError` (đã xóa). Giao diện: `describeError` hiện câu theo mã (VI/EN); `api/client.ts` phản hồi lỗi không phải JSON hoặc 5xx → "Máy chủ trung gian báo lỗi, thử lại sau". Test: `unit/erpUpstreamErrors.test.ts`, `unit/upstreamErrorUi.test.ts`, ca B2 và B3 của `e2e/daily-set-import.e2e.test.ts`. Cấu hình nguồn qua IP LAN (`http://192.168.1.201:4100`) và https có host thường qua kiểm cấu hình `AC-SUP-04.24` (đã thử). Header service token của Cloudflare Access (`CF-Access-Client-Id/Secret`) **chưa hỗ trợ**: nguồn sau Access cần bypass đường dẫn `/api/erp/v1/*` (đã có `X-API-Key`) hoặc một Q mới.

## 16. Đề xuất B3c Cloudflare Access Service Token cho nguồn ERP (`ĐÃ DUYỆT 18/11/2026`; Q-104, Q-105 `CONFIRMED`)
Story/AC: `US-SUP-04`, `AC-SUP-04.32 → .39`. Mở rộng mục 14 (nhiều nguồn). Quyền: không đổi (`import.run`; `system-config.edit` cho cờ ở "Chi tiết kết nối"). Không đổi SP, schema.

**Cấu hình:** mỗi nguồn có thêm biến tùy chọn `ERP_SOURCE_<ID>_CF_ACCESS_ID`, `ERP_SOURCE_<ID>_CF_ACCESS_SECRET` (đủ cả hai hoặc không có; chỉ với URL `https://`). `parseErpSources` trả thêm danh sách lý do bỏ nguồn (chỉ mã nguồn, lý do) để `ImportModule` ghi log; `ErpSourceConfig` thêm `cfAccess?: { clientId, clientSecret }`.

**Kiến trúc:**
- `infrastructure/erp-export-client.ts`: `send()` thêm hai header **chỉ khi** nguồn có `cfAccess`, kể cả `/health`; nhận diện Access chặn (302/303 tới `*.cloudflareaccess.com`, 401/403 HTML) → `FailedDependencyError('…', 'ERP_GATEWAY_AUTH_REJECTED')`; vẫn `redirect: 'manual'`, hủy thân phản hồi, không bao giờ đọc hay chuyển HTML của Access.
- `common/errors.ts`: `UpstreamErrorCode` thêm `ERP_GATEWAY_AUTH_REJECTED`.
- `describe()` thêm `zeroTrust: boolean`; `ErpConnection` thêm `zeroTrust`; `ErpConnectionDetails.tsx` hiện "Qua cổng Zero Trust: có/không".
- Giao diện: `imports.upstream.ERP_GATEWAY_AUTH_REJECTED` (VI/EN); test hiện có buộc đủ mã ở server và giao diện.

**Test phải có (tên ca mang mã AC):** `AC-SUP-04.32` (thiếu một biến → bỏ nguồn và log không lộ giá trị; http + token → bỏ; rỗng/khoảng trắng = không có); `AC-SUP-04.33` (hai server giả: header chỉ tới nguồn có token, mọi lời gọi kể cả `/health`; nguồn khác không nhận; không theo redirect nên token không tới host khác); `AC-SUP-04.34` (302 tới `*.cloudflareaccess.com`, 401/403 HTML → `ERP_GATEWAY_AUTH_REJECTED`; JSON 401 vẫn `ERP_AUTH_REJECTED`; redirect host khác → `ERP_BAD_RESPONSE`; thân HTML không vào lỗi); `AC-SUP-04.35` (quét chuỗi Client ID/Secret thử ở status, preview, ghi, `connection`, lỗi, log, nhật ký, Swagger, mã nguồn giao diện, `.env.example`); `AC-SUP-04.36`, `.37` (cờ `zeroTrust`; `reachable=false` khi Access chặn); `AC-SUP-04.38` (chữ VI/EN đủ khóa).

**Đã code (18/11/2026):** `config/configuration.ts` (`parseErpSourcesDetailed`, `cfAccess`, `ErpSourceIssue`, `erpIssues`), header và nhận diện Access chặn ở `infrastructure/erp-export-client.ts` (`isAccessBlock`), mã `ERP_GATEWAY_AUTH_REJECTED` ở `common/errors.ts`, `zeroTrust` ở `ErpConnection`, log nguồn bị bỏ ở `import.module.ts`, giao diện `ErpConnectionDetails.tsx`, câu lỗi ở `imports.upstream`. Test: `unit/erpCloudflareAccess.test.ts` (25 ca).

**Tài liệu:** `server/.env.example` và `docs/operations/erp-nguon.md` thêm mẫu nguồn `erp-cloudflare` (không giá trị thật) và hướng dẫn tạo Service Token, chính sách Service Auth cho `api/erp/v1`.
