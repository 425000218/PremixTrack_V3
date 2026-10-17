# TASK-B04 — Bước 4 (F03a): nạp Master Data

Ngày: 17/10/2026 · Nhánh `feat/b04-nap-master` → PR vào `dev` · Trạng thái: **đã duyệt 17/10/2026** (mục 8: 1(a), 2(a), 3 đồng ý, 4 để bước 5)
Nguồn: kế hoạch mục 4 bước 4; đặc tả 5.3 (dòng "Nạp Master"), 7.3 (BR-31, BR-31a, BR-32, BR-22, BR-22a), 8.1–8.4, 9, Phụ lục B, E.2 dòng F03; `FEATURE-03-import.md`; `domain/roles-permissions.md` (`import.view`, `import.run`); bản FE (chỉ đọc): `ImportMasterDataService`, `MasterDataAnalyzer`, `PreviewImportService`, `ImportAnalysis`, `MssqlMasterDataRepository`, `parsers/masterDataParser.ts`, `parsers/sheetRows.ts`, `excel/readWorkbook.ts`, `LocalRawFileStorage`, `importRoutes.ts`, `src/features/import/SingleFileTab.tsx`.

## 1. Phạm vi
- Trong:
  - Xem trước file `Master Data.xlsx`: đọc 4 sheet, kiểm cấp sheet/cột (BR-22) và cấp dòng (`validateMasterData` đã chép từ FE), **không ghi CSDL**.
  - Ghi: gửi lại file, server đọc và kiểm lại (không tin kết quả xem trước). Có lỗi → từ chối cả file, không ghi gì. Không lỗi → trong **một transaction**: tạo lần nạp `MASTER` (`sys_Import_Batch`), cập nhật theo mã 4 bảng `dim_Factory`, `dim_Material`, `dim_Supplier`, `dim_Factory_Material` (BR-31), đánh dấu ngưng dùng / bật lại (BR-31a), ghi nhật ký (GV-09).
  - Lưu file gốc ra đĩa (như FE).
  - Màn hình "Nạp dữ liệu" (`/imports`) với tab **Master Data**.
- Ngoài phạm vi (bước 5): bộ 5 file ngày chốt, Forecast, **lịch sử nạp** (`usp_Import_ListBatches`, `usp_Import_ListIssues`, tab Lịch sử), kiểm chéo BR-15d.
- Non-goals (2.3) đã đối chiếu: không ánh xạ cột tự học (BR-22), không kết nối D365, không nạp file theo dõi tay, không đọc cột giá (BR-01).

## 2. Quyết định
Mục "Cần chủ dự án chốt" ở mục 8. Bảng dưới là đề xuất của agent, chủ dự án duyệt cùng plan.

| # | Đề xuất | Lý do |
|---|---|---|
| F1 | **Một SP** `usp_Import_MasterData` làm trọn phần CSDL trong transaction của chính nó: tạo lần nạp, upsert 4 bảng, BR-31a, nhật ký; trả `BatchID` và số đếm. Không tách `usp_Import_CreateBatch` | E.2 cho phép "một procedure tổng nhận nhiều TVP". Không phải thêm lớp UnitOfWork vào Service ở bước này. Bước 5 vẫn dùng được `withTransaction` nếu cần |
| F2 | 4 kiểu TVP mới trong `database/procedures/_types/`: `MasterPlantList`, `MasterItemList`, `MasterPlantItemList`, `MasterVendorList` | Ghi nhiều dòng bằng TVP (rules). Không đổi bảng nào, không đổi `baseline.json` |
| F3 | Sheet `Vendor Items` **bỏ qua** như FE | Schema không có bảng NCC–NL (FE: DM-17 chưa làm), sheet có cột giá (BR-01). E.2 ghi "TVP 5 sheet" nhưng chỉ 4 sheet có bảng đích |
| F4 | Parser, bộ đọc Excel đặt ở lớp 3: `import/infrastructure/` (`excel/read-workbook.ts`, `parsers/sheet-rows.ts`, `parsers/master-data.parser.ts`). Chép từ FE kèm test `masterDataParser.test.ts`, chỉ đổi đường dẫn import | E.0: "đọc Excel" thuộc lớp Repository. Parser là hàm thuần trên mảng dòng nên test không cần file thật |
| F5 | Làm tròn `Bao (kg)` về kg nguyên ở lớp Service bằng `roundKg` có sẵn trong `import/domain/quantity.ts` | FE làm tròn trong repository (`Math.round`). Bản 3 không để quy tắc ở lớp 3 (BR-01a). Không sửa domain |
| F6 | Route: `POST /api/v1/imports/master-data/preview` (200, không ghi) và `POST /api/v1/imports/master-data` (201). Multipart, trường `file` | REST theo tài nguyên (GV-06). Bước 5 thêm `/imports/daily-set…`, `/imports/forecast…` cùng kiểu. FE gộp vào `/imports/preview` + `batchType`, bản 3 tách để mỗi route một DTO, một service |
| F7 | Quyền `import.run` cho cả hai route. Thêm điều kiện **phạm vi nhà máy `ALL`**: vai trò `ASSIGNED` có `import.run` vẫn bị 403 | Master Data ghi danh mục của mọi nhà máy. G5 "mặc định từ chối khi không xác định được phạm vi"; đặc tả 3.4 "nhà máy ngoài phạm vi → từ chối". Dữ liệu khởi tạo chỉ ADMIN, PLANNER có `import.run` (đều `ALL`) nên không đổi hành vi hiện tại |
| F8 | Nhận file: chỉ `.xlsx`, tối đa 20 MB, 1 file, giữ trong bộ nhớ (`FileInterceptor` của NestJS, multer đã có sẵn qua `@nestjs/platform-express`). Kiểm thêm chữ ký file ZIP (`PK\x03\x04`), không chỉ đuôi tên | Như FE (20 MB). Chữ ký file chặn file đổi đuôi (skill.md mục 5 "upload file độc hại") |
| F9 | Lưu file gốc: thư mục `IMPORT_RAW_DIR` (`.env`, mặc định `storage/imports` trong `server/`, thêm vào `.gitignore`). Tên file theo nội dung: `MASTER/<SHA-256>.xlsx`, ghi **trước** khi gọi SP; file đã có thì bỏ qua. `sys_Import_Batch.FileChecksum` giữ SHA-256 để tìm lại file | Tên theo checksum không cần `BatchID` nên không phải ghi file giữa transaction. SP lỗi → file thừa vô hại, nạp lại cùng nội dung dùng lại đúng file đó |
| F10 | Xem trước báo `alreadyImported` (lần nạp cũ có cùng SHA-256) như FE, qua SP đọc `usp_Import_FindByChecksum`. Chỉ để báo, vẫn ghi được | Có trong hợp đồng xem trước của FE |
| F11 | Ngày nạp (`SnapshotDate` của lần nạp MASTER) = "hôm nay" theo `APP_TIMEZONE` (`AppClock`), truyền từ app vào SP | G9; FE cũng lấy `today()` |
| F12 | So thay đổi bằng collation nhị phân như FE: đổi hoa/thường của tên cũng tính là "cập nhật". Không đụng `PIC`, `DisplayDecimals`, `LeadTimeDays`, `IsTracked` (AC-02.05) | BR-31 |
| F13 | Kết quả ghi trả số đếm theo từng bảng: thêm, cập nhật, không đổi, ngưng dùng, bật lại | Người nạp thấy ngay tác dụng của BR-31a |
| F14 | Bảng lỗi của bản xem trước (có thể vài trăm dòng) hiển thị với phân trang Tất cả/50/20/10, sắp xếp, lọc theo sheet, tìm theo nội dung, **tính ở trình duyệt** trên mảng lỗi API đã trả về | skill.md mục 8. Đây là kết quả của một lần xem trước, không phải danh sách lưu trong CSDL, nên không cần API phân trang |

## 3. I-P-O

| Bước | Input | Processing | Output |
|---|---|---|---|
| Xem trước | File `.xlsx` (multipart `file`) | Kiểm quyền `import.run` + phạm vi `ALL` → kiểm file (đuôi, cỡ, chữ ký ZIP) → đọc 4 sheet, dò dòng tiêu đề theo tên cột (BR-22) → `validateMasterData` (vùng, nhóm, đơn vị Kg, Bao > 0, trùng mã, Plant Items có mã kho / mã NL trong cùng file, độ dài) → tra lần nạp cùng SHA-256. Không ghi CSDL | `totalRows`, `validRows`, `errorRows`, số dòng từng sheet, `errors[]` (`sheet`, `row`, `column`, `message`), `canCommit`, `alreadyImported` |
| Ghi | Cùng file | Như trên; có lỗi → 400 kèm danh sách lỗi, không ghi gì → lưu file gốc → `usp_Import_MasterData` (một transaction: lần nạp, upsert 4 bảng, BR-31a, nhật ký) | 201: `batchId`, `totalRows`, số đếm theo từng bảng |

**User Flow**
```mermaid
flowchart TD
  A([Màn hình Nạp dữ liệu, tab Master Data]) --> B[Chọn file Master Data.xlsx]
  B --> C[Bấm Xem trước: gửi file]
  C --> D{File hợp lệ? đuôi, cỡ, đủ sheet và cột}
  D -- Không --> E[Báo lỗi file hoặc cột thiếu] --> B
  D -- Có --> F{Có lỗi dòng?}
  F -- Có --> G[Bảng lỗi theo dòng, nút Ghi bị khóa] --> B
  F -- Không --> H[Số dòng từng sheet; báo nếu file đã nạp trước đó]
  H --> I[Bấm Ghi: gửi lại file]
  I --> J[Server đọc, kiểm lại, lưu file gốc, gọi usp_Import_MasterData]
  J --> K{Lỗi khi ghi?}
  K -- Có --> L[Hoàn tác toàn bộ, báo lỗi] --> B
  K -- Không --> M([Số thêm / cập nhật / không đổi / ngưng dùng / bật lại theo từng bảng])
```

## 4. Thành phần

**SQL** (dùng skill `change-database`; chủ dự án chạy)
- `procedures/_types/MasterPlantList.sql`, `MasterItemList.sql`, `MasterPlantItemList.sql`, `MasterVendorList.sql` (`IF TYPE_ID(...) IS NULL CREATE TYPE`, như `IdList`).
- `procedures/import/usp_Import_MasterData.sql`:
  - Tham số: 4 TVP, `@ImportDate DATE`, `@FileName`, `@FileChecksum`, `@TotalRows`, `@ActorUserID`, `@ActorUsername`, `@IpAddress`.
  - `SET XACT_ABORT ON`, `BEGIN TRY / BEGIN TRAN … COMMIT / CATCH ROLLBACK; THROW`.
  - Lớp an toàn (Service đã kiểm, SP vẫn chặn): TVP nhà máy hoặc NL rỗng → `THROW 50400`; mã kho trong file đang thuộc một nhà máy **khác mã** trong CSDL mà nhà máy đó không có trong file → `THROW 50409` kèm mã (tránh lỗi UNIQUE 2627 không rõ nghĩa).
  - Upsert theo mã, dạng tập hợp (`UPDATE … FROM @tvp` khi có khác biệt theo collation nhị phân, rồi `INSERT … WHERE NOT EXISTS`); không dùng `MERGE`.
  - BR-31a: mã có trong CSDL mà không có trong file → `IsActive = 0`; có lại trong file → `IsActive = 1`. Áp cho cả 4 bảng; `IsTracked` giữ nguyên.
  - Ghi `sys_Import_Batch` (`BatchType = MASTER`, `ValidRows = TotalRows`, `ErrorRows = 0`), `usp_Audit_Write` (`import.master`, `EntityType = sys_Import_Batch`, chi tiết là các số đếm) trong cùng transaction.
  - Trả một tập kết quả: `BatchID` + số đếm. Không công thức nghiệp vụ (G3), không hàm riêng của 2022 (G10).
- `procedures/import/usp_Import_FindByChecksum.sql` (chỉ đọc).

**Server, module `import`** (mới)
- `import.module.ts`; `controllers/master-data-import.controller.ts`; `dto/import.dto.ts` (Swagger multipart, mô tả kết quả).
- `services/preview-master-data.service.ts`, `services/import-master-data.service.ts`, `services/master-data-analysis.ts` (đọc + kiểm, dùng chung cho hai service, như `MasterDataAnalyzer` của FE).
- `ports.ts`: `MasterDataFileReader`, `MasterDataImportRepository`, `ImportBatchLookup`, `RawFileStorage` + DI token.
- `infrastructure/`: `excel/read-workbook.ts`, `parsers/sheet-rows.ts`, `parsers/master-data.parser.ts` (chép FE), `xlsx-master-data-file-reader.ts` (đọc + SHA-256), `local-raw-file-storage.ts` (ghi `wx`; khi làm: tên file chỉ là SHA-256 dạng hex do server tính, nên không cần `safeFileName` của FE).
- `repositories/sql-master-data-import.repository.ts` (dựng 4 `sql.Table` cho TVP, gọi SP), `repositories/sql-import-batch.repository.ts`.
- Domain: dùng nguyên `import/domain/masterData.ts`, `rowIssue.ts`, `quantity.ts`. Không thêm, không sửa hàm domain.
- `common/`: kiểu file tải lên + hàm kiểm chữ ký ZIP (dùng lại ở bước 5); `config`: `IMPORT_RAW_DIR`, `.env.example`.
- Guard: dùng `@RequirePermission('import.run')`; kiểm phạm vi `ALL` ở service (F7).

**Client**
- `imports/ImportPage.tsx` (tab Master Data; bước 5 thêm tab khác), `imports/MasterDataTab.tsx`, `imports/importsApi.ts`; `apiRequest` gửi được `FormData`.
- Menu "Nạp dữ liệu" theo `import.view`; tab Master Data cần `import.run`, không có thì báo "chỉ có quyền xem lịch sử nạp (bước 5)". Route `/imports`.
- Trạng thái: đang gửi, lỗi file (400: danh sách cột thiếu), bảng lỗi dòng (F14), kết quả ghi, lỗi server + "Thử lại".

**Test**
- Unit: `masterDataParser.test.ts` chép FE; service xem trước, ghi với repository giả (có lỗi → không gọi repository, không lưu file; làm tròn Bao; phạm vi `ASSIGNED` → 403; `alreadyImported`); kiểm chữ ký ZIP; `safeFileName`.
- e2e `tests/e2e/master-data-import.e2e.test.ts` (HTTP thật, repository giả): 401, 403 thiếu `import.run`, 403 `ASSIGNED`; 400 khi thiếu file, sai đuôi, đổi đuôi (không phải ZIP), quá 20 MB, thiếu sheet, thiếu cột (đúng tên cột); xem trước có lỗi dòng; ghi 201; Swagger có 2 đường dẫn. **Workbook tạo ngay trong test bằng `xlsx` với dữ liệu ảo**, không dùng file thật.
- DB `tests/db/import.db.test.ts` (`withRollback`, mã thử `ZZ…`): nạp lần 1 thêm đủ; nạp lại không thêm dòng (AC-03.01 phần "nạp lại"); đổi tên → cập nhật; PIC, DisplayDecimals, LeadTimeDays, IsTracked giữ nguyên (AC-02.05); bỏ mã khỏi file → `IsActive = 0`, đưa lại → `1` (BR-31a); mã kho xung đột → 50409, không để dữ liệu dở; có dòng `sys_Import_Batch` và nhật ký; G1 quét SP mới.
- Test tĩnh (`sqlGuards`) quét các file SQL mới.

## 5. Tài liệu theo 6 bước

**User Story**
- US-03a.1 Là người lập kế hoạch, tôi muốn nạp file Master Data xuất từ ERP để danh mục nhà máy, nguyên liệu, NCC, cặp theo dõi khớp với ERP mà không phải nhập tay.
- US-03a.2 Là người lập kế hoạch, tôi muốn xem trước lỗi theo từng dòng (sheet, dòng, cột) trước khi ghi để sửa file một lần cho đúng.
- US-03a.3 Là người lập kế hoạch, tôi muốn nạp lại Master mà không mất PIC, số lẻ, lead time, trạng thái theo dõi đã chỉnh trên web.
- US-03a.4 Là người lập kế hoạch, tôi muốn mã không còn trong file mới được đánh dấu ngưng dùng thay vì bị xóa, để dữ liệu cũ vẫn xem được.
- US-03a.5 Là quản trị viên, tôi muốn mỗi lần nạp ghi lại ai nạp, lúc nào, kết quả ra sao để truy vết khi danh mục sai.

**AC (Given-When-Then)**
| Mã | Given | When | Then |
|---|---|---|---|
| AC-03a.01 | Có `import.run`, phạm vi `ALL`; file hợp lệ (dữ liệu ảo: 2 NM, 3 NL, 2 NCC, 4 cặp) | `POST /imports/master-data/preview` | 200; `canCommit = true`; số dòng từng sheet đúng; CSDL không đổi |
| AC-03a.02 | Như trên | `POST /imports/master-data` | 201; thêm 2/3/2/4; có 1 dòng `sys_Import_Batch` `MASTER` và 1 dòng nhật ký `import.master` |
| AC-03a.03 (AC-03.01) | Đã nạp file ở AC-03a.02 | Nạp lại cùng file | 201; mọi bảng 0 thêm, 0 cập nhật; số dòng 4 bảng không đổi. Với file Master mẫu của chủ dự án: 6 NM, 26 NL, 14 NCC, 72 cặp (kiểm tay, file không vào repo) |
| AC-03a.04 (AC-02.05) | NL đã sửa PIC, DisplayDecimals; NCC đã có lead time; cặp đã tắt theo dõi | Nạp lại Master | Các thuộc tính đó giữ nguyên |
| AC-03a.05 (BR-31a) | CSDL có NL `X`; file mới không có `X` | Ghi | `X.IsActive = 0`, không xóa; nạp file có lại `X` → `IsActive = 1` |
| AC-03a.06 (AC-03.04) | File thiếu cột `Org codes` ở sheet Plants | Xem trước hoặc ghi | 400 / `canCommit = false`, thông báo nêu đúng "Org codes"; không có lần nạp mới |
| AC-03a.07 | File có dòng lỗi (Region lạ, UOM khác Kg, trùng Item code, Plant Items mã kho lạ) | Ghi | 400 kèm từng lỗi (sheet, dòng, cột); không ghi gì (cả file bị từ chối) |
| AC-03a.08 (AC-03.05) | SP lỗi giữa chừng (mã kho xung đột) | Ghi | 409; 4 bảng, lần nạp, nhật ký giữ như trước |
| AC-03a.09 | Không token / thiếu `import.run` / vai trò `ASSIGNED` có `import.run` | Gọi 2 route | 401 / 403 / 403 |
| AC-03a.10 | File không phải `.xlsx`, đổi đuôi, rỗng / > 20 MB | Gọi 2 route | 400 kèm lý do / 413 `PAYLOAD_TOO_LARGE` (khi làm: multer chặn cỡ, Exception Filter có sẵn mã 413) |
| AC-03a.11 | Đã nạp file có SHA-256 này | Xem trước lại | `alreadyImported` có `batchId`, thời điểm; vẫn ghi được |
| AC-03a.12 | Giao diện, có `import.run` | Chọn file → Xem trước → Ghi | Bảng lỗi phân trang, lọc sheet, tìm; nút Ghi khóa khi có lỗi; kết quả hiện số đếm từng bảng. Không có `import.view`: không có menu, mở `/imports` → "Không có quyền" |

## 6. Kiểm tra dự kiến
`server/`: `npm run build`, `npx tsc --noEmit`, `npm test`, `npm run lint`; `client/`: `npm run build`; đột biến, mỗi lần một chỗ rồi khôi phục (bỏ kiểm phạm vi `ALL`; bước ghi dùng lại kết quả xem trước thay vì kiểm lại; bỏ kiểm chữ ký ZIP); trình duyệt với server tạm + repository giả (như bước 2–3). `npm run test:db`: chủ dự án chạy sau khi tạo các SP mới (lệnh soạn sẵn ở `docs/operations/local-development.md`).

## 7. Rủi ro
- SP và TVP mới chưa được SQL Server kiểm cú pháp tới khi chủ dự án chạy.
- Thư viện đọc Excel chưa chốt (R1, mục 8 câu 1): ảnh hưởng `package.json`, CI (`npm ci` phải tải được gói).
- `baseline.json` đếm UNIQUE: nếu test G2 trên DB đếm cả khóa chính của kiểu bảng (TVP) thì phải loại kiểu bảng khỏi phép đếm. Bước 2 thêm `IdList` (có PRIMARY KEY) và `test:db` vẫn PASS nên khả năng thấp; sẽ kiểm lại câu đếm trong `schema.db.test.ts`.

## 8. Câu hỏi đã chốt (chủ dự án duyệt 17/10/2026: "1(a) xlsx từ CDN SheetJS, 2(a) áp đúng chữ BR-31a cho NCC, 3 đồng ý F7 phạm vi ALL, 4 lịch sử nạp để bước 5")
1. **Thư viện đọc Excel (R1 trong danh sách công nghệ, thầy chưa trả lời).** (a) `xlsx` bản mới từ CDN chính thức của SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, ghi trong `package.json`, khóa trong `package-lock.json`): giữ nguyên bộ đọc của FE, không có lỗ hổng của bản 0.18.5. (b) `exceljs` từ npm: phải viết lại `read-workbook.ts` (khoảng 30 dòng: ô ngày trả `Date`, ô chữ định dạng trả đối tượng), parser giữ nguyên. **Agent đề xuất (a).** Bản 0.18.5 trên npm không dùng.
2. **BR-31a với NCC tự tạo từ PO Pending (BR-21, bước 5)** → ghi `Q-007`. NCC tự tạo không có trong sheet Vendors, nên lần nạp Master sau sẽ đánh dấu ngưng dùng theo đúng chữ của BR-31a. (a) Áp đúng chữ: mọi NCC vắng trong file → `IsActive = 0` (chỉ ẩn khỏi ô chọn, dữ liệu PO vẫn giữ). (b) Không đánh dấu ngưng dùng NCC ở bước nạp Master; chỉ áp BR-31a cho NM, NL, cặp. (c) Thêm cột nguồn gốc NCC: đổi schema, không đề xuất. **Agent đề xuất (a)**, xem lại ở bước 5 khi có dữ liệu PO Pending.
3. **F7 (phạm vi `ALL` mới được nạp Master)**: đồng ý thêm điều kiện này không?
4. **Lịch sử nạp** giữ ở bước 5 theo E.3 (bước 4 chỉ trả kết quả ngay sau khi ghi; nhật ký thao tác vẫn có dòng `import.master`)?
