# Chạy trên máy dev

Đã xác minh ngày 15/10/2026 trên Windows 11, Node.js 24.18, npm 11.16, sqlcmd 16 (ODBC 17).

Quy trình dưới đây chạy ứng dụng trên máy local và kết nối tới SQL Server của môi
trường phát triển qua `DB_HOST`. Địa chỉ máy chủ, tài khoản và mật khẩu chỉ đặt
trong biến môi trường hoặc `server/.env` local; không ghi các giá trị này vào
repository, log hoặc tài liệu được commit.

## 1. Cài đặt

```powershell
npm run install:all
copy server\.env.example server\.env
```

Mở `server\.env` và điền cấu hình SQL Server của môi trường phát triển:

```dotenv
DB_HOST=<địa chỉ SQL Server được cấp>
DB_PORT=<cổng SQL Server, mặc định 1433>
DB_NAME=PremixTrack_V3
DB_USER=<SQL login ứng dụng>
DB_PASSWORD=  # điền mật khẩu SQL login ứng dụng
DB_ENCRYPT=false
DB_TRUST_SERVER_CERTIFICATE=true
```

Không đặt dấu ngoặc nhọn khi thay giá trị thật. Nếu SQL Server dùng cổng mặc
định, đặt `DB_PORT=1433`. `server/.env` không được commit.

`server/.env` để trống `DB_HOST` thì server vẫn chạy, và `/api/v1/health` báo `database.status = NOT_RUN`. Server từ chối khởi động khi `DB_NAME` là `PremixTrackDB` hoặc `PremixTrack_DB`.

## 2. Lệnh

| Việc                                                  | Lệnh (ở thư mục gốc) | Lệnh trong thư mục con                                  |
| ----------------------------------------------------- | -------------------- | ------------------------------------------------------- |
| Build server + client                                 | `npm run build`      | `server/`: `npm run build` · `client/`: `npm run build` |
| Test (domain, khung, test tĩnh SQL, e2e không cần DB) | `npm test`           | `server/`: `npm test`                                   |
| Test trên DB thật (G2, G1, G8)                        | `npm run test:db`    | `server/`: `npm run test:db`                            |
| Chạy server dev (cổng 3000)                           | `npm run dev:server` | `server/`: `npm run start:dev`                          |
| Chạy client dev (cổng 5173, chuyển `/api` sang 3000)  | `npm run dev:client` | `client/`: `npm run dev`                                |
| Chạy server bản build                                 |                      | `server/`: `npm start`                                  |
| Lint server                                           |                      | `server/`: `npm run lint`                               |
| Xem trước lệnh SQL                                    | `npm run db:plan`    |                                                         |

Địa chỉ: API `http://localhost:3000/api/v1`, Swagger `http://localhost:3000/api/docs` (cần mật khẩu: tài khoản ứng dụng có quyền `api-docs.view`), giao diện `http://localhost:5173`.

`npm run test:db` đọc `server/.env`. Nhóm test này cần một login được đọc bảng và ghi trong transaction (khai bằng `DB_TEST_USER`, `DB_TEST_PASSWORD`). Login ứng dụng chỉ có quyền `EXECUTE`. Khi chưa cấu hình DB, toàn bộ nhóm này báo `skipped`.

## 3. Tạo CSDL PremixTrack_V3 (chỉ làm khi CSDL chưa có)

Nếu `PremixTrack_V3` đã được chủ dự án dựng trên SQL Server từ xa, bỏ qua
mục này và chuyển sang mục 4. Chỉ chủ dự án chạy các lệnh tạo schema, login,
seed và stored procedure sau khi đã duyệt từng lệnh. **Không** đụng
`PremixTrackDB` (bản deploy cũ) và `PremixTrack_DB` (của GE).

Thông tin kết nối chỉ đặt trong biến môi trường của phiên PowerShell, **hoặc** trong `database/scripts/.env.sql` (chép từ `database/scripts/sqlcmd.example.env`, mỗi dòng `KEY=VALUE`; file này bị `.gitignore` chặn, `run-sql.ps1` tự đọc, biến đã đặt tay được ưu tiên). Không ghi vào file khác, không dán vào chat:

```powershell
$env:SQLCMDSERVER   = '<địa chỉ SQL Server>,<cổng>'
$env:SQLCMDUSER     = '<login quản trị>'
$env:SQLCMDPASSWORD = '<mật khẩu>'
$env:PT_APP_LOGIN    = 'premixtrack_v3_app'
$env:PT_APP_PASSWORD = '<mật khẩu mạnh cho login ứng dụng>'

powershell -File database/scripts/run-sql.ps1                          # 1. xem trước lệnh (không ghi gì)
powershell -File database/scripts/run-sql.ps1 -Step schema -Execute    # 2. tạo DB + 24 bảng, compat 150
powershell -File database/scripts/run-sql.ps1 -Step login  -Execute    # 3. login ứng dụng: chỉ EXECUTE + VIEW DEFINITION
powershell -File database/scripts/run-sql.ps1 -Step seed   -Execute    # 4. cfg_System + 4 vai trò + 55 quyền
```

Mọi lệnh đều có dạng `sqlcmd -C -b -I -f 65001 -d <db> -i <file>`:

- `-f 65001`: đọc file theo UTF-8 (G1).
- `-b`: dừng ngay khi gặp lỗi.
- `-I`: bật QUOTED_IDENTIFIER.
- `-C`: tin chứng chỉ máy chủ.

File schema tự dừng nếu DB đã có bảng. File seed chạy lại được.

Sau khi tạo xong: điền `server/.env` (`DB_USER = PT_APP_LOGIN`), chạy `npm run dev:server`, mở `/api/v1/health` và kiểm `database.status = UP`, `compatibilityLevel = 150`. Sau đó chạy `npm run test:db`.

## 3a. Kiểm tra kết nối trước khi build/chạy app

Thực hiện trên máy local, không cần ghi thông tin kết nối vào lệnh hoặc file
được commit:

```powershell
sqlcmd -S $env:SQLCMDSERVER -U $env:SQLCMDUSER -P $env:SQLCMDPASSWORD -C -Q "SELECT DB_NAME() AS CurrentDatabase, compatibility_level FROM sys.databases WHERE name = N'PremixTrack_V3';"
```

Kết quả phải có database `PremixTrack_V3` và compatibility level `150`. Nếu
chưa có database hoặc chưa được cấp SQL login, dừng ở bước này và nhờ chủ dự
án cấp quyền; không dùng `PremixTrackDB` hoặc `PremixTrack_DB`.

## 3b. Build và chạy ứng dụng với database từ xa

Từ thư mục gốc repository:

```powershell
npm run build
npm run dev:server
```

Giữ cửa sổ server đang chạy, mở PowerShell thứ hai:

```powershell
npm run dev:client
```

Mở `http://localhost:5173`. Client chuyển các request `/api` tới server
NestJS ở `http://localhost:3000`; server mới là thành phần kết nối SQL Server.
Kiểm tra nhanh bằng `http://localhost:3000/api/v1/health` hoặc
`http://localhost:3000/api/docs` (trình duyệt hỏi tên đăng nhập và mật khẩu của tài khoản ứng dụng có quyền `api-docs.view`, mặc định ADMIN). Health phải báo database `UP`; nếu báo
`NOT_RUN`, kiểm tra lại `DB_HOST`, `DB_USER`, `DB_PASSWORD` trong
`server/.env`.

### Chạy thử "server phục vụ giao diện" (một cổng, như khi deploy)

Dùng để kiểm bản triển khai (US-ALL-08, `docs/operations/deploy.md`) ngay ở máy dev, không cần Vite. Build giao diện, rồi đặt `WEB_DIST_DIR` trỏ tới `client/dist` khi chạy server:

```powershell
cd client; npm run build; cd ..
cd server; npm run build
$env:WEB_DIST_DIR = "../client/dist"   # hoặc ghi vào server/.env; đường dẫn tương đối tính từ thư mục server
node dist/main.js                       # hoặc: npm start
```

Mở `http://localhost:3000/` (giao diện) và `http://localhost:3000/position` rồi F5 (không được 404). `http://localhost:3000/api/v1/health` và `/api/docs` vẫn như cũ (Swagger vẫn hỏi mật khẩu Basic Auth). Không đặt `WEB_DIST_DIR` (hoặc để trống) thì server chỉ có API, giao diện chạy bằng `npm run dev:client` như trên. Cổng 3000 đang bận thì đặt `PORT` khác. Đăng nhập thử qua cùng origin này là cách kiểm cookie `pt_refresh` (`Path=/api/v1/auth`) hoạt động khi giao diện và API chung một cổng.

### Build và chạy thử bằng Docker (tùy chọn, cần cài Docker)

Triển khai thật dùng `Dockerfile` và `docker-compose.yml` ở gốc repo (cổng host 3003, thư mục trên LXC 101; deploy chạy tay bằng workflow `deploy.yml` trên GitHub, không chạy từ máy dev: `docs/operations/deploy.md` mục 7.2, quay lui mục 7.3). Ở máy dev có Docker thì thử trước khi đẩy lên máy chủ, **chỉ với `.env` giả** (không dùng DB thật, không dán bí mật vào lệnh hay chat):

```powershell
docker build -t premixtrack-v3-app:test .
# .env giả tạm, ngoài repo: JWT_SECRET ngẫu nhiên >= 32 ký tự; để trống DB_HOST thì health báo database NOT_RUN
docker run -d --name pt3-thu --env-file <đường dẫn .env giả> -p 3103:3000 premixtrack-v3-app:test
curl http://localhost:3103/api/v1/health
docker rm -f pt3-thu; docker rmi premixtrack-v3-app:test
```

Dùng cổng khác 3003 và 3000 để khỏi đụng cổng đang chạy. Dọn đúng thứ vừa tạo (không `docker system prune`).

Sau khi sửa code, không cần cài lại dependency; chạy lại `npm run build` và
khởi động lại tiến trình server/client. Khi cần chạy test tích hợp với CSDL:

```powershell
npm run test:db
```

Nhóm test này đọc cấu hình từ `server/.env`; các test ghi dữ liệu phải chạy
trong transaction và hoàn tác theo quy ước của repository.

## 4. Bước 1 (F01a): stored procedure, JWT, tài khoản ADMIN đầu tiên

Chủ dự án duyệt rồi mới chạy. Biến `SQLCMD*` đặt như mục 3:

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước: 5 file audit/ rồi auth/
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute   # tạo hoặc cập nhật SP (CREATE OR ALTER, chạy lại được)
```

Thêm vào `server/.env` (không commit):

- `JWT_SECRET`: chuỗi ngẫu nhiên dài ít nhất 32 ký tự. Tạo bằng `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`. Để trống thì máy dev dùng khóa tạm, và khởi động lại server là phải đăng nhập lại. Khi `NODE_ENV=production` thì bắt buộc phải có.
- `JWT_EXPIRES_IN`: thời hạn **access token**, ví dụ `15m` (mặc định từ Q-012, 01/11/2026; trước đó `8h`) hoặc `30m`. Để mặc định thì **xóa dòng này** khỏi `server/.env` (nếu còn `8h` từ trước, nó ghi đè mặc định mới).
- `REFRESH_TOKEN_TTL_DAYS`: refresh token sống bao nhiêu ngày, mặc định `7`. Refresh token nằm ở cookie `pt_refresh` (`HttpOnly; SameSite=Strict; Path=/api/v1/auth`), không có trong body; server chỉ lưu SHA-256 trong `dbo.sys_Refresh_Token` (mục 22).
- `COOKIE_SECURE`: cờ `Secure` của cookie refresh. Mặc định `true` khi `NODE_ENV=production`, `false` ở dev (http, Vite proxy cùng origin nên không cần CORS). Chỉ đặt tay khi cần ghi đè; sau reverse proxy HTTPS cần `true` thì phải bật `TRUST_PROXY` để Express biết kết nối gốc là HTTPS.

Tạo tài khoản ADMIN đầu tiên. Lệnh này chỉ chạy được khi chưa có ADMIN nào đang hoạt động. Mật khẩu được hỏi tại chỗ, không hiện chữ và phải nhập 2 lần; mật khẩu không nằm trong lệnh, file hay log:

```powershell
cd server
npm run build
npm run create-admin -- --username <tên> --full-name "<họ tên>"
```

Kiểm tra sau khi tạo:

1. `npm run test:db`.
2. `npm run dev:server` và `npm run dev:client`, rồi mở `http://localhost:5173` và đăng nhập.
3. Thử đổi mật khẩu, sau đó đăng xuất.

Lưu ý: giao diện chỉ giữ token trong bộ nhớ, nên F5 là phải đăng nhập lại. Đây là hành vi đúng, không phải lỗi.

## 5. Bước 2 (F01b): quản lý tài khoản

Chủ dự án duyệt rồi mới chạy. Lệnh giống mục 4. `run-sql.ps1 -Step procedures` chạy `_types/` trước (kiểu `dbo.IdList`), sau đó tới 14 SP theo thư mục: `audit/`, `auth/`, `factory/`, `role/`, `user/`:

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước: _types/IdList.sql + 14 SP
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/users.db.test.ts` có 13 test, mọi ghi đều hoàn tác.
2. Đăng nhập bằng ADMIN, mở menu "Tài khoản". Thử tạo, sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa tài khoản vừa tạo (chưa đăng nhập lần nào).
3. Danh sách nhà máy cần có dữ liệu `dim_Factory`. Bước 4 mới nạp Master Data; trước đó ô chọn nhà máy để trống, nên chưa tạo được tài khoản FACTORY.

## 6. Bước 3 (F02a): danh mục chỉ xem

Chủ dự án duyệt rồi mới chạy. Lệnh giống mục 4. `run-sql.ps1 -Step procedures` nay chạy thêm 4 SP ở `material/`, `supplier/`, `factory-material/` và cập nhật `factory/usp_Factory_List.sql` (`CREATE OR ALTER`, chạy lại được, không cần backup):

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/catalog.db.test.ts` có 6 test; dữ liệu thử mã `ZZ…` chèn trong transaction rồi hoàn tác.
2. Đăng nhập, mở menu "Danh mục". Trước bước 4 các tab trống ("Chưa có dữ liệu, hãy nạp Master Data") — đúng hành vi.

## 7. Bước 4 (F03a): nạp Master Data

Chủ dự án duyệt rồi mới chạy. Bước này thêm 4 kiểu TVP ở `_types/` (`MasterPlantList`, `MasterItemList`, `MasterPlantItemList`, `MasterVendorList`, chỉ tạo khi chưa có) và 2 SP ở `import/` (`usp_Import_MasterData`, `usp_Import_FindByChecksum`). Không đổi bảng nào, nên không cần backup để chạy SP.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước: _types/ trước, rồi SP theo thư mục
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Nếu chạy tay từng file (như khi dựng DB bằng SSMS), giữ thứ tự kiểu trước, SP sau, và luôn `-f 65001` (G1). Thông tin đăng nhập lấy từ biến môi trường `SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`:

```powershell
foreach ($f in 'MasterPlantList','MasterItemList','MasterPlantItemList','MasterVendorList') { sqlcmd -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/_types/$f.sql" }
sqlcmd -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/import/usp_Import_MasterData.sql
sqlcmd -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/import/usp_Import_FindByChecksum.sql
```

Lấy bộ 5 file từ ERP giả lập MOCK_SV (nút "Lấy từ ERP", `AC-SUP-04.8` → `.15`): đặt `ERP_BASE_URL` (gốc MOCK_SV, ví dụ `http://localhost:4100`), `ERP_API_KEY` (khóa `X-API-Key` của MOCK_SV, không commit), tùy chọn `ERP_TIMEOUT_MS` (mặc định 15000) trong `server/.env`; thiếu một trong hai biến thì giao diện báo "chưa cấu hình ERP". Server chỉ gọi đúng địa chỉ này, client không gửi được URL. Nhiều nguồn ERP (ô chọn nguồn), "Chi tiết kết nối" cho ADMIN và demo ERP mất kết nối: `docs/operations/erp-nguon.md`. Nút Đồng ý tạo TO (`AC-SUP-14.14`) chỉ ghi vào nguồn nêu ở `ERP_WRITE_SOURCE` (mã một nguồn); để trống thì V3 từ chối ghi, xem `docs/operations/erp-nguon.md` mục 8.

Nạp từ thư mục ngày ở máy chủ (khối "Nạp từ thư mục máy chủ", `AC-SUP-04.16` → `.23`): người vận hành chép 5 file ERP của một ngày vào `<IMPORT_RAW_DIR>/<ddmmyy>/` (tên theo ngày xuất D, ví dụ `171126` cho 17/11/2026; production: `/opt/DataImport_premixtrack_v3/imports/171126/`, đọc được bởi uid 1001). Không cần biến `.env` mới. Server chỉ đọc (không xóa, không chuyển file); thư mục `ONHAND/`, `_tmp/`… là nơi lưu file gốc, không phải thư mục ngày.

Cấu hình: `server/.env` thêm `IMPORT_RAW_DIR` nếu muốn đổi chỗ lưu file gốc (mặc định `storage/imports` trong `server/`, đã chặn trong `.gitignore`).

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/import.db.test.ts` có 6 test; workbook ảo mã `ZZ…` ghi trong transaction rồi hoàn tác. Lưu ý: trong transaction đó BR-31a tạm đánh dấu ngưng dùng mọi mã đang có mà không nằm trong file thử; ROLLBACK trả lại như cũ.
2. **Backup `PremixTrack_V3` trước khi nạp file Master thật** (ghi thật vào 4 bảng danh mục).
3. Đăng nhập ADMIN hoặc PLANNER → menu "Nạp dữ liệu" → tab Master Data → chọn file Master mẫu → Xem trước → Ghi. Đáp án AC-03.01: 6 nhà máy, 26 NL, 14 NCC, 72 cặp. Nạp lại cùng file: mọi bảng 0 thêm, 0 cập nhật. Mở "Danh mục" để xem dữ liệu.

## 8. Bước 5 (F03b): bộ 5 file ngày chốt, Forecast, lịch sử nạp (chờ chủ dự án duyệt và chạy)

Bước này thêm 9 kiểu TVP ở `_types/` (`ImportSohList`, `ImportMovementList`, `ImportPoPendingList`, `ImportNewSupplierList`, `ImportPoReceiptList`, `ImportTransferList`, `ImportForecastList`, `ImportQualityIssueList`, `ImportReceiptNumberList`; chỉ tạo khi chưa có) và 15 SP ở `import/`. **Không đổi bảng** nên không cần migration. Chạy SP không ghi dữ liệu; **sao lưu trước khi nạp dữ liệu thật**.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước: _types/ trước, rồi SP theo thư mục
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Nếu chạy tay từng file: kiểu trước, SP sau, luôn `-f 65001` (G1):

```powershell
foreach ($f in 'ImportSohList','ImportMovementList','ImportPoPendingList','ImportNewSupplierList','ImportPoReceiptList','ImportTransferList','ImportForecastList','ImportQualityIssueList','ImportReceiptNumberList') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/_types/$f.sql" }
foreach ($f in 'CreateBatch','OnHand','Movement','PoPending','PoReceipt','Transfer','Forecast','WriteQualityIssues','GetReference','LookupReceipts','GetLatest','GetPreviousMovement','GetReceiptsBetween','ListBatches','ListIssues') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/import/usp_Import_$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/importDailySet.db.test.ts` có 11 ca (ngày chốt ảo 2031-03-05, mã `ZZ…`, ghi trong transaction rồi hoàn tác): một transaction cho 5 file, nạp lại không nhân đôi, hoàn tác khi lỗi giữa chừng, NCC mới, POR theo khoảng ngày, TO Shipped → Received, Forecast thay đúng version, lịch sử và cảnh báo. Dán số ca PASS vào PR.
2. Đăng nhập PLANNER → "Nạp dữ liệu" → tab Bộ ngày chốt: chọn đủ 5 file → Xem trước → Ghi dữ liệu. **Backup `PremixTrack_V3` trước khi nạp bộ file thật.** Nạp Master trước (mã NM, NL phải có trong Master, BR-21).
3. Nạp lại cùng bộ: số dòng các bảng dữ liệu không đổi (thay, không nhân đôi). Thử bộ có ngày chốt cũ hơn ngày mới nhất: phải tick "Tôi xác nhận nạp bù". Mở tab Lịch sử nạp xem cảnh báo kiểm chéo.
4. Execution plan (skill.md mục 4): với dữ liệu thật, bật "Include Actual Execution Plan" trong SSMS cho `EXEC dbo.usp_Import_ListBatches` và `EXEC dbo.usp_Import_GetReceiptsBetween`, ghi số đo vào `docs/tien-do.md`; chưa có số đo thì chưa thêm chỉ mục.

## 11. Migration 003 — ma trận quyền mới (bước 5a, chờ chủ dự án duyệt và chạy)

DB `PremixTrack_V3` đã dựng đang có 59 dòng quyền. Migration `database/migrations/003_permission_matrix_5a.sql` đưa về 54 dòng (ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6): chỉ xóa 9 dòng nghiệp vụ của ADMIN, thêm 4 dòng (`audit.view` cho ADMIN, `factory-material.edit` cho PLANNER, `delivery-plan.edit` và `demand-override.edit` cho FACTORY). Chạy lại được. DB dựng mới sau này đã có ma trận mới từ `seed/02_sys_Role.sql`, không cần migration.

Có ghi vào dữ liệu nên **backup trước** (đường dẫn `<thư mục backup>` do chủ dự án chọn), rồi chạy:

```powershell
sqlcmd -C -b -I -f 65001 -d PremixTrack_V3 -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'/var/opt/mssql/backups/PremixTrack_V3_truoc_003.bak' WITH INIT, COMPRESSION"
sqlcmd -C -b -I -f 65001 -d PremixTrack_V3 -i database/migrations/003_permission_matrix_5a.sql
```

Kết quả mong đợi: bảng đếm cuối script ADMIN 20, FACTORY 10, PLANNER 18, VIEWER 6. Sau đó `cd server; npm run test:db` (ca `schema.db.test.ts` "seed … 54 quyền" chỉ qua sau migration) và dán kết quả vào PR. Hoàn tác: khôi phục bản backup (hoặc chạy lại 59 dòng cũ từ lịch sử git của `02_sys_Role.sql`).

## 12. Bước 6 (F04a): bảng vị thế, chi tiết cặp (chờ chủ dự án duyệt và chạy)

Bước này thêm 2 SP ở `database/procedures/position/`: `usp_Position_LoadSnapshot`, `usp_Position_ListSnapshotDates`. Không đổi schema, không migration. `CREATE OR ALTER` nên chạy lại được, không cần sao lưu riêng cho SP; nên sao lưu `PremixTrack_V3` trước khi chạy `test:db` lần đầu của bước này theo thói quen của dự án.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng hai file (luôn `-f 65001`, G1):

```powershell
foreach ($f in 'usp_Position_LoadSnapshot','usp_Position_ListSnapshotDates') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/position/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/position.db.test.ts` có 7 ca (ngày chốt ảo 2099-03-10, mã `ZZ…`, ghi trong transaction rồi hoàn tác): đủ 2 SP, ngày mới nhất trước, 11 tập kết quả, version dự báo đúng (BR-14), khóa hiệu lực (BR-04), TO đi đường (BR-20), PO FIFO, phiếu nhận sau C, phạm vi `@OnlyUserID`, SP không trả cột DOI hay mức. Dán số ca PASS vào mô tả PR.
2. Đăng nhập, mở menu "Vị thế": thấy 72 cặp ở ngày 23/10/2026 (dữ liệu demo), mở chi tiết một cặp.
3. Execution plan (skill.md mục 4), chạy trong SSMS với "Include Actual Execution Plan", ghi số đo vào `docs/tien-do.md`; chưa có số đo thì chưa thêm chỉ mục:

```sql
USE PremixTrack_V3;
SET STATISTICS IO, TIME ON;
EXEC dbo.usp_Position_LoadSnapshot @SnapshotDate = '2026-10-23';                                   -- cả bảng (72 cặp)
EXEC dbo.usp_Position_LoadSnapshot @SnapshotDate = '2026-10-23', @FactoryID = 1494, @MaterialID = 1379;  -- một cặp (id lấy từ dim_Factory, dim_Material)
EXEC dbo.usp_Position_ListSnapshotDates;
SET STATISTICS IO, TIME OFF;
```

## 13. Bước 8 (F06): tồn bị khóa (chờ chủ dự án duyệt và chạy)

Bước này thêm 3 SP ở `database/procedures/block/`: `usp_Block_List`, `usp_Block_Create`, `usp_Block_Release`. Không đổi schema, không migration. `CREATE OR ALTER` nên chạy lại được; nên sao lưu `PremixTrack_V3` trước khi chạy `test:db` lần đầu của bước này.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng ba file (luôn `-f 65001`, G1):

```powershell
foreach ($f in 'usp_Block_List','usp_Block_Create','usp_Block_Release') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/block/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/blocks.db.test.ts` có 17 ca (ngày chốt ảo 2099-03-10, mã `ZZ…`, ghi trong transaction rồi hoàn tác). Dán số ca PASS vào mô tả PR.
2. Đăng nhập PLANNER hoặc FACTORY, menu "Tồn bị khóa": khóa một lượng nhỏ trên dữ liệu demo (ngày chốt 23/10/2026), xem Vị thế đổi khả dụng, rồi **mở khóa để dọn lại**.
3. Execution plan của `usp_Block_Create` (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục.

### Thêm 26/11/2026 (B9): `usp_Block_Summary` cho 3 thẻ của Tồn bị khóa

SP mới, chỉ đọc, `CREATE OR ALTER`, không đổi schema, không động tới 3 SP cũ. Chạy lên `PremixTrack_V3` (chờ chủ dự án duyệt):

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/block/usp_Block_Summary.sql"
```

Chưa chạy SP này thì `GET /blocks/summary` trả 500 và ba thẻ hiện "—" (bảng và chip vẫn dùng được). Sau khi chạy: `cd server; npm run test:db` (ca tóm tắt của `blocks.db.test.ts`), rồi mở "Tồn bị khóa" kiểm số thẻ khớp bảng khi lọc theo nhà máy.

## 14. Bước 9 (F02b): cấu hình chung, ngưỡng theo cặp, thuộc tính, theo dõi cặp (chờ chủ dự án duyệt và chạy)

Bước này thêm 8 SP: `config/usp_Config_Get`, `config/usp_Config_Update`, `threshold/usp_Threshold_List`, `threshold/usp_Threshold_Upsert`, `threshold/usp_Threshold_Delete`, `material/usp_Material_UpdateAttributes`, `supplier/usp_Supplier_UpdateLeadTime`, `factory-material/usp_FactoryMaterial_SetTracking`. Không đổi schema, không migration. `CREATE OR ALTER` nên chạy lại được; nên sao lưu `PremixTrack_V3` trước khi chạy `test:db` lần đầu của bước này.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng tám file (luôn `-f 65001`, G1):

```powershell
foreach ($f in 'config/usp_Config_Get','config/usp_Config_Update','threshold/usp_Threshold_List','threshold/usp_Threshold_Upsert','threshold/usp_Threshold_Delete','material/usp_Material_UpdateAttributes','supplier/usp_Supplier_UpdateLeadTime','factory-material/usp_FactoryMaterial_SetTracking') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/config.db.test.ts` (ngày PO thử 2099-03-10, mã `ZZ…`, ghi trong transaction rồi hoàn tác; có ca sửa tạm `cfg_System` rồi hoàn tác). Dán số ca PASS vào mô tả PR.
2. Giao diện `/catalog`: ADMIN sửa PIC, số lẻ, lead time, Cấu hình chung; PLANNER tắt/bật theo dõi cặp, ghi đè ngưỡng. Kiểm tay có ghi thật thì **hoàn lại giá trị cũ** sau khi kiểm (đổi ngưỡng, bật lại cặp, trả cấu hình về giá trị cũ).
3. Execution plan của `usp_Threshold_List`, `usp_Config_Update` (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục.

## 15. Bước 11 (F08): đề nghị mua (chờ chủ dự án duyệt và chạy)

Bước này thêm 1 kiểu TVP và 4 SP: `_types/PurchaseRequestLineList`, `purchase-request/usp_PurchaseRequest_List`, `_Create`, `_ChangeStatus`, `_GetForExport`. Không đổi schema (bảng `fact_Purchase_Request` đã có), không migration. `CREATE OR ALTER` nên chạy lại được; kiểu TVP tạo khi chưa có. Nên sao lưu `PremixTrack_V3` trước khi chạy `test:db` lần đầu của bước này.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng năm file (luôn `-f 65001`, G1; kiểu TVP trước SP):

```powershell
foreach ($f in '_types/PurchaseRequestLineList','purchase-request/usp_PurchaseRequest_List','purchase-request/usp_PurchaseRequest_Create','purchase-request/usp_PurchaseRequest_ChangeStatus','purchase-request/usp_PurchaseRequest_GetForExport') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/purchaseRequest.db.test.ts` (ngày tạo thử 2099-03-10 và 2099-03-11, mã `PR9903…`, mã `ZZ…`, ghi trong transaction rồi hoàn tác). Dán số ca PASS vào mô tả PR.
2. Giao diện `/purchase-requests`: PLANNER tạo, đổi trạng thái, xuất Excel; ADMIN chỉ xem. Kiểm tay có ghi thật thì **đổi các đề nghị thử sang CANCELLED** (đề nghị không xóa được).
3. Execution plan của `usp_PurchaseRequest_List`, `_Create` (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục.

## 16. Bước 12 (F04b): nhu cầu tháng sửa tay, cờ BR-49 → BR-51 (chờ chủ dự án duyệt và chạy)

Bước này thêm 3 SP mới `demand-override/usp_DemandOverride_List`, `_History`, `_Create` và **sửa** `position/usp_Position_LoadSnapshot` (nay trả 12 tập: thêm 3 cột cấu hình ở tập 1, cửa sổ Movement dài hơn ở tập 3, tập 12 mới). Không đổi schema, không migration; `fact_Demand_Override` chỉ thêm dòng. `CREATE OR ALTER` nên chạy lại được. **Thứ tự: chạy SP trước, rồi mới chạy server bản mới** (server bản mới đọc 12 tập). Nên sao lưu `PremixTrack_V3` trước khi chạy `test:db` lần đầu của bước này.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng bốn file (luôn `-f 65001`, G1):

```powershell
foreach ($f in 'demand-override/usp_DemandOverride_List','demand-override/usp_DemandOverride_History','demand-override/usp_DemandOverride_Create','position/usp_Position_LoadSnapshot') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/demandOverride.db.test.ts` (ngày chốt thử 2099-03-10, mã `ZZ…`, ghi trong transaction rồi hoàn tác) và `position.db.test.ts` (đã sửa lên 12 tập). Dán số ca PASS vào mô tả PR.
2. Giao diện `/position/detail`, mục "Nhu cầu tháng": **`fact_Demand_Override` chỉ thêm dòng nên kiểm tay có ghi thật lên DB demo không dọn được bằng xóa** ("bỏ sửa tay" cũng là một dòng mới). Nên kiểm ghi bằng `test:db` (hoàn tác); nếu kiểm tay thì ghi lại cặp, tháng đã sửa vào bàn giao và kết thúc bằng một dòng "bỏ sửa tay" để cặp về dự báo của file.
3. Execution plan của `usp_Position_LoadSnapshot` (cửa sổ Movement nay dài tới đầu tháng của C − `UnusedStockDays`, tối đa khoảng ba tháng) và `usp_DemandOverride_List` (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục. Gợi ý số đo: bật `SET STATISTICS TIME ON` rồi chạy thân SP với ngày chốt mới nhất, so với bản trước (mục 12).

## 17. Bước 10 (F07): kế hoạch giao tuần (chờ chủ dự án duyệt và chạy)

Bước này thêm 1 kiểu TVP và 3 SP: `_types/DeliveryPlanChangeList`, `delivery-plan/usp_DeliveryPlan_GetWeek`, `_PoOptions`, `_SaveWeek`. Không đổi schema (bảng `fact_Delivery_Plan` và cột `UpdatedAt` đã có), không migration. `CREATE OR ALTER` nên chạy lại được; kiểu TVP tạo khi chưa có. **Sao lưu `PremixTrack_V3` trước** khi chạy script và `test:db` lần đầu của bước này.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng bốn file (luôn `-f 65001`, G1; kiểu TVP trước SP):

```powershell
foreach ($f in '_types/DeliveryPlanChangeList','delivery-plan/usp_DeliveryPlan_GetWeek','delivery-plan/usp_DeliveryPlan_PoOptions','delivery-plan/usp_DeliveryPlan_SaveWeek') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. File `tests/db/deliveryPlan.db.test.ts` (tuần thử chứa 2099-03-10, mã `ZZP…`, số PO `ZZPO-…`, ghi trong transaction rồi hoàn tác). Dán số ca PASS vào mô tả PR.
2. Giao diện `/delivery-plans` (khi bước giao diện xong): kiểm tay có ghi thật thì **xóa các dòng kế hoạch thử** (lưu lại lưới đã bỏ dòng) và ghi lại.
3. Execution plan của `usp_DeliveryPlan_GetWeek`, `_SaveWeek` (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục.

## 18. Bước 14 (F01c + M09): vai trò, ma trận quyền, xem nhật ký (chờ chủ dự án duyệt và chạy)

Bước này thêm 1 kiểu TVP và 5 SP, **sửa** 1 SP: `_types/PermissionCodeList`, `role/usp_Role_Get`, `_Create`, `_Update`, `_Delete`, `audit/usp_Audit_List`, và `role/usp_Role_List` (nay có lọc, tìm, sắp xếp, phân trang và trả HAI tập: tổng, trang). Không đổi schema (`sys_Role`, `sys_Role_Permission`, `sys_Audit_Log` đã có), không migration. `CREATE OR ALTER` nên chạy lại được; kiểu TVP tạo khi chưa có. **Sao lưu `PremixTrack_V3` trước** khi chạy script và `test:db` lần đầu của bước này. **Thứ tự: chạy SP trước, rồi mới chạy server bản mới** (server bản mới đọc `usp_Role_List` hai tập; server cũ đọc tập đầu sẽ lấy nhầm dòng tổng).

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
```

Hoặc chạy riêng bảy file (luôn `-f 65001`, G1; kiểu TVP trước SP):

```powershell
foreach ($f in '_types/PermissionCodeList','role/usp_Role_List','role/usp_Role_Get','role/usp_Role_Create','role/usp_Role_Update','role/usp_Role_Delete','audit/usp_Audit_List') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy:

1. `cd server; npm run test:db`. Hai file mới: `tests/db/roles.db.test.ts` (vai trò mã `ZZ_…`, tài khoản `zz_…`, ghi trong transaction rồi hoàn tác) và `tests/db/audit.db.test.ts` (hành động tiền tố `zzaud.`, hoàn tác); `users.db.test.ts` đã sửa theo `usp_Role_List` hai tập. Dán số ca PASS vào mô tả PR.
2. Giao diện "Phân quyền" và "Nhật ký": kiểm tay có ghi thật (tạo, sửa, xóa vai trò) thì **hoàn lại ngay** (xóa vai trò thử, trả quyền về như cũ). `sys_Audit_Log` chỉ thêm dòng nên các dòng `role.*` của lần kiểm không xóa được; ghi vào bàn giao.
3. Execution plan của `usp_Audit_List` (lọc theo khoảng thời gian dùng `IX_Audit_At`; tìm theo `Detail` quét bảng) khi nhật ký lớn (skill.md mục 4): chưa có số đo thì chưa thêm chỉ mục. Cần quyền `SHOWPLAN`, chủ dự án duyệt lệnh.

## 19. Bước 15 (F08b): danh sách cần mua (chờ chủ dự án sao lưu, duyệt và chạy)

Bước 1 của F08b (CSDL) thêm **bảng mới** `dbo.fact_Purchase_Need` (migration 004), **2 mã quyền** `purchase-need.view`, `purchase-need.edit` (migration 005, ma trận 54 → 57 dòng) và 3 SP `purchase-need/usp_PurchaseNeed_List`, `_Upsert`, `_ChangeStatus`. API `/purchase-needs` và giao diện (tab ở Đề nghị mua, nút ở Kế hoạch giao) đi kèm cùng PR, không cần chạy thêm lệnh nào ngoài các bước dưới. **Đây là lệnh ghi lên `PremixTrack_V3`: agent không tự chạy.** Thứ tự bắt buộc: sao lưu → migration 004 → migration 005 → SP → `test:db`. Mọi lệnh chạy lại được (`IF OBJECT_ID`, `NOT EXISTS`, `CREATE OR ALTER`). Không đụng `PremixTrackDB`, `PremixTrack_DB`.

1. **Sao lưu** (đổi đường dẫn cho máy của bạn):

```powershell
sqlcmd -C -d master -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'/var/opt/mssql/backups/PremixTrack_V3_truoc_F08b.bak' WITH INIT, COMPRESSION"
```

2. **Migration 004 (bảng) rồi 005 (quyền)**:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/004_fact_Purchase_Need.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/005_permission_purchase_need.sql
```

3. **Ba SP** (hoặc `powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute` để chạy cả thư mục):

```powershell
foreach ($f in 'usp_PurchaseNeed_List','usp_PurchaseNeed_Upsert','usp_PurchaseNeed_ChangeStatus') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/purchase-need/$f.sql" }
```

4. **Kiểm tra nhanh** (chỉ đọc): bảng có 8 cột; `sys_Role_Permission` có 57 dòng (ADMIN 21, PLANNER 20, FACTORY 10, VIEWER 6).

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS Cot FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.fact_Purchase_Need'); SELECT RoleCode, COUNT(*) AS Quyen FROM dbo.sys_Role_Permission GROUP BY RoleCode ORDER BY RoleCode; SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]PurchaseNeed[_]%' ORDER BY name"
```

5. **`test:db`**: `cd server; npm run test:db`. File mới `tests/db/purchaseNeed.db.test.ts` (nhà máy/NL mã `ZZ…`, ghi trong transaction rồi hoàn tác); `schema.db.test.ts` nay đòi bảng mới, 57 quyền (ADMIN 21, PLANNER 20). Dán số ca PASS vào mô tả PR. PR đổi schema và SP **chỉ merge sau khi** có kết quả này.
6. Vai trò **tự tạo ở F01c** không bị migration 005 đụng: muốn dùng danh sách cần mua thì ADMIN thêm hai mã ở màn hình Phân quyền.
7. **Chạy lại sau sửa nhỏ (27/10/2026)** — chú thích SP `_ChangeStatus` đổi chữ "ĐÃ" (để G1 hết báo nhầm) và migration 005 thêm câu sửa mô tả ADMIN "20 → 21". Cả hai chạy lại được:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/purchase-need/usp_PurchaseNeed_ChangeStatus.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/005_permission_purchase_need.sql
cd server; npm run test:db
```

8. Hoàn tác (chỉ khi bảng còn rỗng): khôi phục bản sao lưu, hoặc `DROP TABLE dbo.fact_Purchase_Need` và xóa 3 dòng `purchase-need.*` của `sys_Role_Permission`.

## 20. Rà soát chéo 28/10/2026: cấu hình khi triển khai (RS-03, RS-06)

- **Sau reverse proxy (nginx, IIS...):** đặt `TRUST_PROXY=<số lớp proxy>` (thường 1) trong `server/.env`. Mặc định 0: server dùng IP kết nối trực tiếp. Không đặt thì mọi người dùng cùng một IP (của proxy): 5 lần đăng nhập sai của một người chặn tất cả trong 15 phút, và nhật ký ghi IP của proxy. Chỉ đặt khi thật sự có proxy, vì khi đó `X-Forwarded-For` do proxy ghi mới đáng tin.
- **Mã hóa kết nối SQL Server:** mặc định `DB_ENCRYPT=false`, `DB_TRUST_SERVER_CERTIFICATE=true` (hợp mạng LAN hiện tại). Có chứng chỉ hợp lệ trên SQL Server thì đặt `DB_ENCRYPT=true`, `DB_TRUST_SERVER_CERTIFICATE=false`.
- **Cache kết quả tính vị thế (01/12/2026, AC-POS-01.84 → .87):** server giữ kết quả `LoadPositionRowsService` trong bộ nhớ tiến trình `POSITION_CACHE_TTL_MS` ms (mặc định 60000, tối đa 20 khóa). Mọi request `POST/PUT/PATCH/DELETE` đều xóa cache trước khi trả phản hồi, nên số luôn mới ngay sau thao tác ghi trong ứng dụng; TTL chỉ giới hạn độ cũ khi dữ liệu đổi **ngoài** ứng dụng (chạy script SQL, sửa tay trong SSMS): sau khi chạy script ghi, chờ tối đa 60 s hoặc khởi động lại server. Tắt cache: `POSITION_CACHE_TTL_MS=0` trong `server/.env` rồi khởi động lại. Cache chỉ đúng khi chạy **một** bản server (hiện tại); chạy nhiều bản sau cân bằng tải thì phải tắt hoặc đổi sang cache dùng chung. Hiện không có job định kỳ hay đường ghi nào không qua HTTP; thêm sau này thì gọi `ReadCacheRegistry.invalidateAll()` sau khi ghi.
- **Đo thời gian phản hồi (AC-POS-01.83):** mọi API trả header `Server-Timing` (DevTools → Network → chọn request → Timing): `sql` = tổng thời gian chờ stored procedure, `pos-domain` = tính vị thế ở domain, `pos-cache` = `hit` / `shared` / `miss` / `off`. Chỉ có tên mốc và số ms.

## 21. Health qua stored procedure (Q-002, Q-N02 (a)) — chờ chủ dự án duyệt và chạy

`GET /api/v1/health` không còn chạy câu `SELECT` trực tiếp; nó gọi `dbo.usp_System_Health` (`database/procedures/system/`). Không đổi schema, không migration. SP chỉ đọc (tên DB, mức tương thích), `CREATE OR ALTER` nên chạy lại được, **không cần sao lưu** vì không ghi gì. Login ứng dụng chỉ có `EXECUTE` là đủ gọi SP (dòng `sys.databases` của chính DB đang kết nối luôn đọc được).

Chưa chạy SP thì `/health` báo `database.status = DOWN` kèm lý do "Chưa tạo stored procedure kiểm tra sức khỏe" cho tới khi tạo; chưa có `.env` hoặc DB thì vẫn `NOT_RUN` như trước.

```powershell
powershell -File database/scripts/run-sql.ps1 -Step procedures            # xem trước
powershell -File database/scripts/run-sql.ps1 -Step procedures -Execute
# hoặc chỉ SP này:
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/system/usp_System_Health.sql
cd server; npm run test:db      # thêm tests/db/health.db.test.ts (3 ca: SP có, 1 dòng 150, login ứng dụng gọi được)
```

Kiểm tay (chỉ đọc): `sqlcmd -C -d PremixTrack_V3 -f 65001 -Q "EXEC dbo.usp_System_Health"` phải ra một dòng `DbName = PremixTrack_V3`, `CompatibilityLevel = 150`; sau đó `GET /api/v1/health` báo `database.status = UP`.

## 22. Refresh token (Q-012, US-ALL-03), chặng 1 CSDL — chờ chủ dự án sao lưu, duyệt và chạy

Chặng 1 của `feat/auth-refresh-token` thêm **bảng mới** `dbo.sys_Refresh_Token` (migration 006) và 4 SP `auth/usp_Auth_IssueRefreshToken`, `_RotateRefreshToken`, `_RevokeRefreshToken`, `_RevokeUserRefreshTokens`. Chưa có API hay giao diện dùng chúng (chặng 2, 3), nên chạy xong **server hiện tại vẫn chạy như cũ**. **Đây là lệnh ghi lên `PremixTrack_V3`: agent không tự chạy.** Thứ tự: sao lưu → migration 006 → 4 SP → `test:db`. Mọi lệnh chạy lại được (`IF OBJECT_ID`, `CREATE OR ALTER`). Không đụng `PremixTrackDB`, `PremixTrack_DB`.

1. **Sao lưu.** SQL Server chạy trong container Linux, nên `BACKUP ... TO DISK` ghi vào đường dẫn **trên máy chủ SQL**, không phải ổ của laptop: đường dẫn kiểu `D:\Backup\...` vẫn báo thành công nhưng file nằm trong container, ngoài volume, coi như **không có bản sao lưu** (phát hiện 01/11/2026). Chỉ dùng `/var/opt/mssql/backups/` (trên host là `/opt/services/sql-server/backups/`):

```powershell
sqlcmd -C -d master -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'/var/opt/mssql/backups/PremixTrack_V3_truoc_refresh_token.bak' WITH INIT, COMPRESSION"
# kiểm file có thật (chỉ đọc):
sqlcmd -C -d master -f 65001 -b -Q "EXEC master.sys.xp_dirtree N'/var/opt/mssql/backups', 1, 1"
```

   Chưa thấy file `PremixTrack_V3_truoc_refresh_token.bak` trong kết quả thì **chưa chạy migration 006**.

2. **Migration 006 (bảng)**:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/006_sys_Refresh_Token.sql
```

3. **Bốn SP**:

```powershell
foreach ($f in 'usp_Auth_IssueRefreshToken','usp_Auth_RotateRefreshToken','usp_Auth_RevokeRefreshToken','usp_Auth_RevokeUserRefreshTokens') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/auth/$f.sql" }
```

4. **Kiểm tra nhanh** (chỉ đọc): bảng có 8 cột; 4 SP có mặt.

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS Cot FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.sys_Refresh_Token'); SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]Auth[_]%RefreshToken%' ORDER BY name"
```

5. **`test:db`**: `cd server; npm run test:db`. File mới `tests/db/refreshToken.db.test.ts` (người dùng thử `zz_rt_…`, ghi trong transaction rồi hoàn tác); `schema.db.test.ts` nay đòi thêm bảng (26 bảng, 241 cột, 68 CHECK, 56 FK, 18 UNIQUE). Dán số ca PASS vào mô tả PR.
6. **Ca reuse ghi thật (tùy chọn, ngoại lệ G8)**: trong `withRollback`, COMMIT của SP chỉ giảm `@@TRANCOUNT` rồi CATCH ROLLBACK tất cả, nên không quan sát được "thu hồi còn hiệu lực sau THROW 50401". Ca đó nằm trong `describe` riêng, **tắt mặc định**, chỉ chạy khi bạn duyệt và đặt `DB_TEST_ALLOW_COMMIT=1`; nó ghi thật một người dùng `zz_rt_commit` rồi tự xóa (token, nhật ký, người dùng) trong `afterAll`. Login test cần quyền `DELETE` ba bảng đó.

```powershell
cd server; $env:DB_TEST_ALLOW_COMMIT = '1'; npx vitest run --project db tests/db/refreshToken.db.test.ts
```

7. Hoàn tác (chỉ khi bảng còn rỗng): khôi phục bản sao lưu hoặc `DROP TABLE dbo.sys_Refresh_Token`; 4 SP bỏ bằng `DROP PROCEDURE`.
8. Lưu ý đã biết: bảng có khóa ngoại tới `sys_User` (không `CASCADE`). Người có refresh token chắc chắn đã đăng nhập nên đã có dòng `sys_Audit_Log`, tức đã bị `usp_User_Delete` coi là "có dữ liệu" (D3); hai ràng buộc không mâu thuẫn. Dọn dòng hết hạn: chưa làm (chưa có số đo, `.agent/rules.md`).

## 23. TASK-du-bao-chot PR-A: bảng cfg_Forecast_Selection và SP file chốt dự báo (soạn xong, **chờ chủ dự án duyệt và chạy**)

Thiết kế đã duyệt 08/11/2026 (`docs/plans/TASK-du-bao-chot-plan.md`, BR-55 → BR-57). PR-A thêm 1 bảng (migration 007), đổi 2 SP (`usp_Import_Forecast`, `usp_Position_LoadSnapshot`), thêm 3 SP (`usp_Forecast_ListVersions`, `usp_Forecast_ListSelections`, `usp_Forecast_SelectFinal`, thư mục `database/procedures/forecast/`). Không đổi bảng sẵn có. **SQL chạy trước, deploy mã sau, không có cửa sổ lỗi**: `usp_Position_LoadSnapshot` mới trả 15 tập nhưng vẫn giữ hai cột dự báo cũ ở tập 2, nên mã cũ (đọc 12 tập đầu theo vị trí) chạy đúng; hai cột này xóa ở việc FC-DROP-OLD-COLS (plan mục 8).

```powershell
# 1. Sao lưu DB trước (BACKUP DATABASE PremixTrack_V3 ...)
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/007_cfg_Forecast_Selection.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/import/usp_Import_Forecast.sql
foreach ($f in 'ListVersions','ListSelections','SelectFinal') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/forecast/usp_Forecast_$f.sql" }
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/position/usp_Position_LoadSnapshot.sql
cd server; npm run test:db
```

Hoàn tác: chạy lại bản SP cũ lấy từ git (commit `2c2b66f`, trước PR-A) rồi bỏ bảng nếu cần; bảng chỉ chứa lựa chọn, không chứa dự báo:

```powershell
git show 2c2b66f:database/procedures/position/usp_Position_LoadSnapshot.sql | Out-File -Encoding utf8 $env:TEMPold_LoadSnapshot.sql
git show 2c2b66f:database/procedures/import/usp_Import_Forecast.sql | Out-File -Encoding utf8 $env:TEMPold_ImportForecast.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i $env:TEMPold_LoadSnapshot.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i $env:TEMPold_ImportForecast.sql
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "DROP TABLE dbo.cfg_Forecast_Selection"   # tùy chọn; 3 SP forecast có thể để nguyên
```

## ADMIN toàn quyền (BR-58, migration 008) — chờ chủ dự án duyệt

Quyền hiệu lực của ADMIN tính trong code (đủ mọi mã), nên mã mới chạy ngay khi deploy; migration chỉ làm dữ liệu `sys_Role_Permission` khớp (ADMIN 21 → 31 dòng, tổng ma trận gốc 57 → 67). Chỉ THÊM dòng, chạy lại được, không đụng vai trò khác (kể cả vai trò tự tạo như `FULL`).

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/008_admin_full_permissions.sql
```

Kiểm tra (chỉ đọc): ADMIN phải có 31 dòng. Rồi `cd server; npm run test:db` (ca `seed:` ở `schema.db.test.ts` chỉ đếm 4 vai trò gốc, bỏ qua vai trò tự tạo).

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS AdminQuyen FROM dbo.sys_Role_Permission WHERE RoleCode = N'ADMIN'"
```

Hoàn tác: `git revert` PR (code về bộ 21 mã) rồi xóa 10 dòng thêm: `DELETE FROM dbo.sys_Role_Permission WHERE RoleCode = N'ADMIN' AND PermissionCode IN (N'demand-override.edit', N'import.run', N'factory-material.edit', N'block.create', N'block.release', N'delivery-plan.edit', N'purchase-request.create', N'purchase-request.status', N'purchase-request.export', N'purchase-need.edit')`.

## 24. F09 Đề nghị điều chuyển (TASK-TR-DB, migration 009): bảng, cột cấu hình, quyền, 6 SP, 3 SP sửa — chờ chủ dự án sao lưu, duyệt và chạy

Thiết kế đã duyệt 16/11/2026 (`docs/plans/TASK-TR-plan.md`, BR-60 → BR-66, `AC-SUP-13.1 → .11`, `docs/modules/M14-transfer-request.md`). Thêm bảng `fact_Transfer_Request` (kèm 3 chỉ mục), cột `cfg_System.TransferLeadDays` (DEFAULT 2, CHECK 0 → 30), 4 mã quyền `transfer-request.*` (ma trận 67 → 77 dòng: ADMIN +4, PLANNER +4, FACTORY +1, VIEWER +1), 6 SP trong `database/procedures/transfer-request/`; **sửa** 3 SP chỉ bằng cách THÊM ở cuối (`usp_Position_LoadSnapshot` tập 16, `usp_Config_Get` cột cuối, `usp_Config_Update` tham số tùy chọn). Không đổi tên hay xóa bảng, cột nào; mã server hiện chạy trên production vẫn chạy được trước và sau các lệnh này (đã đối chiếu: server đọc 15 tập đầu của vị thế theo vị trí, đọc cấu hình theo tên cột, gọi `usp_Config_Update` bằng tên tham số). Chạy lại được (`IF OBJECT_ID`, `COL_LENGTH`, `NOT EXISTS`, `CREATE OR ALTER`). **Thứ tự bắt buộc: migration trước, SP sau** (SP mới đọc bảng và cột mới).

```powershell
# 1. Sao lưu DB trước (BACKUP DATABASE PremixTrack_V3 ...)
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/009_transfer_request.sql
# 2. Ba SP đã sửa
foreach ($f in 'config/usp_Config_Get','config/usp_Config_Update','position/usp_Position_LoadSnapshot') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
# 3. Sáu SP mới
foreach ($f in 'LoadSuggestionData','Create','List','ListMatchCandidates','ChangeStatus','GetForExport') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/transfer-request/usp_TransferRequest_$f.sql" }
# 4. Kiểm tra bằng test (ghi trong transaction rồi hoàn tác)
cd server; npm run test:db
```

Kiểm tra sau khi chạy (chỉ đọc):

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS Cot FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.fact_Transfer_Request')"   # 12
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT TransferLeadDays FROM dbo.cfg_System WHERE ConfigID = 1"                                          # 2
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT RoleCode, COUNT(*) AS Quyen FROM dbo.sys_Role_Permission WHERE RoleCode IN (N'ADMIN', N'PLANNER', N'FACTORY', N'VIEWER') GROUP BY RoleCode"   # ADMIN 35, PLANNER 24, FACTORY 11, VIEWER 7
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS SP FROM sys.procedures WHERE name LIKE N'usp[_]TransferRequest[_]%'"                   # 6
```

Ma trận 77 dòng chỉ đúng khi DB chưa có vai trò tự tạo; vai trò tự tạo (ví dụ `FULL`) không bị migration đụng, nên số dòng của riêng ADMIN, PLANNER, FACTORY, VIEWER mới là số cần đối chiếu.

Hoàn tác (chỉ khi bảng còn rỗng; SP cũ lấy từ git ở commit `2b94820`, trước task này; mã server hiện tại không dùng bảng mới nên rollback không làm hỏng ứng dụng đang chạy):

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "SET XACT_ABORT ON; BEGIN TRANSACTION; DELETE FROM dbo.sys_Role_Permission WHERE PermissionCode IN (N'transfer-request.view', N'transfer-request.create', N'transfer-request.status', N'transfer-request.export'); ALTER TABLE dbo.cfg_System DROP CONSTRAINT CK_cfg_TransferLead; ALTER TABLE dbo.cfg_System DROP CONSTRAINT DF_cfg_TransferLead; ALTER TABLE dbo.cfg_System DROP COLUMN TransferLeadDays; DROP TABLE dbo.fact_Transfer_Request; COMMIT TRANSACTION;"
foreach ($f in 'config/usp_Config_Get','config/usp_Config_Update','position/usp_Position_LoadSnapshot') { git show "2b94820:database/procedures/$f.sql" | Out-File -Encoding utf8 "$env:TEMP\old_$($f.Replace('/','_')).sql"; sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "$env:TEMP\old_$($f.Replace('/','_')).sql" }
foreach ($f in 'LoadSuggestionData','Create','List','ListMatchCandidates','ChangeStatus','GetForExport') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "DROP PROCEDURE IF EXISTS dbo.usp_TransferRequest_$f" }
```

## 25. F09 Đồng ý tạo TO (TASK-tao-to bước T2, migration 010): cột, loại lần ghi, 4 SP mới, 4 SP sửa — chờ chủ dự án sao lưu, duyệt và chạy

Thiết kế đã duyệt 18/11/2026 (`docs/plans/TASK-tao-to-plan.md`, BR-67 → BR-70, `AC-SUP-14.1 → .30`). Thêm cột `fact_Transfer_Request.PlannedShipDate`, loại lần ghi `ERP_API` ở `CK_Batch_Type`, 4 SP mới, 4 SP sửa chỉ bằng cách THÊM. Mã server hiện tại vẫn chạy đúng trước và sau các lệnh này. **Thứ tự bắt buộc: sao lưu, migration, rồi SP** (SP đọc cột mới). Kết nối lấy từ biến môi trường `SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`.

```powershell
sqlcmd -C -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'<đường dẫn sao lưu>\PremixTrack_V3_truoc_010.bak' WITH COPY_ONLY, INIT, CHECKSUM"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/010_transfer_request_erp.sql
```

```powershell
foreach ($f in 'BeginApprove','ConfirmErpTransfer','LogErpFailure','GetTimeline','List') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/transfer-request/usp_TransferRequest_$f.sql" }
```

```powershell
foreach ($f in 'position/usp_Position_LoadSnapshot','import/usp_Import_ListBatches','import/usp_Import_ListIssues') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra bằng test (ghi trong transaction rồi hoàn tác, G8), chạy trong thư mục `server/`:

```powershell
npm run test:db
```

Kiểm tra sau khi chạy (chỉ đọc). Kết quả đúng: `DoDaiCot` = 3, `definition` có `ERP_API`, `SoSP` = 10, `LanGhiErp` = 0:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COL_LENGTH(N'dbo.fact_Transfer_Request', N'PlannedShipDate') AS DoDaiCot; SELECT definition FROM sys.check_constraints WHERE name = N'CK_Batch_Type'; SELECT COUNT(*) AS SoSP FROM sys.procedures WHERE name LIKE N'usp[_]TransferRequest[_]%'; SELECT COUNT(*) AS LanGhiErp FROM dbo.sys_Import_Batch WHERE BatchType = N'ERP_API'"
```

Đo thời gian và số lần đọc của bảng vị thế (chỉ đọc, plan mục 10). Chạy một lần trước khi cập nhật `usp_Position_LoadSnapshot` (đổi tên file thành `vi-the-truoc-010.txt`), một lần sau, rồi so hai file. Thay `<ngày chốt>` bằng ngày chốt mới nhất:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -o vi-the-sau-010.txt -Q "SET STATISTICS IO, TIME ON; EXEC dbo.usp_Position_LoadSnapshot @SnapshotDate = '<ngày chốt>'"
```

Quay lui **chỉ khi `LanGhiErp` = 0**. Đã có lần ghi `ERP_API` thì không quay CSDL: xóa `ERP_WRITE_SOURCE` khỏi `.env` rồi khởi động lại server, hoặc phục hồi bản sao lưu. Bốn SP cũ lấy từ git ở commit `d836895`, trước task này:

```powershell
foreach ($f in 'transfer-request/usp_TransferRequest_List','position/usp_Position_LoadSnapshot','import/usp_Import_ListBatches','import/usp_Import_ListIssues') { $o = "$env:TEMP\old_$($f.Replace('/','_')).sql"; git show "d836895:database/procedures/$f.sql" | Out-File -Encoding utf8 $o; sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i $o }
```

```powershell
foreach ($f in 'BeginApprove','ConfirmErpTransfer','LogErpFailure','GetTimeline') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "DROP PROCEDURE IF EXISTS dbo.usp_TransferRequest_$f" }
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "SET XACT_ABORT ON; BEGIN TRANSACTION; IF EXISTS (SELECT 1 FROM dbo.sys_Import_Batch WHERE BatchType = N'ERP_API') THROW 50409, N'Đã có lần ghi ERP_API, không hoàn tác được', 1; ALTER TABLE dbo.sys_Import_Batch DROP CONSTRAINT CK_Batch_Type; ALTER TABLE dbo.sys_Import_Batch WITH CHECK ADD CONSTRAINT CK_Batch_Type CHECK (BatchType IN (N'MASTER', N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST')); ALTER TABLE dbo.fact_Transfer_Request DROP COLUMN PlannedShipDate; COMMIT TRANSACTION;"
```

## 26. F09 Chuyển hàng bước 2 (Q-120): sửa `usp_TransferRequest_Create` — chờ chủ dự án sao lưu, duyệt và chạy

Thêm hai tham số tùy chọn ở cuối, không có migration. API đang chạy không truyền hai tham số này nên hoạt động như cũ. **Thứ tự bắt buộc: chạy SP này trước, deploy API của bước 3 sau.** Kết nối lấy từ biến môi trường `SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`.

```powershell
sqlcmd -C -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'/var/opt/mssql/backups/PremixTrack_V3_truoc_chuyen_hang_b2.bak' WITH COPY_ONLY, INIT, COMPRESSION, CHECKSUM"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/procedures/transfer-request/usp_TransferRequest_Create.sql
```

Kiểm tra bằng test (ghi trong transaction rồi hoàn tác, G8), chạy trong thư mục `server/`:

```powershell
npm run test:db
```

Kiểm tra sau khi chạy (chỉ đọc). Kết quả đúng: `SoThamSo` = 11, `ThamSoMoi` = 2, `ChuDung` = 1, `DuLieuThu` = 0:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT COUNT(*) AS SoThamSo, SUM(CASE WHEN name IN (N'@ExpectedSentOutKg', N'@AuditContext') THEN 1 ELSE 0 END) AS ThamSoMoi FROM sys.parameters WHERE object_id = OBJECT_ID(N'dbo.usp_TransferRequest_Create'); SELECT CASE WHEN CHARINDEX(NCHAR(7889) COLLATE Latin1_General_100_BIN2, OBJECT_DEFINITION(OBJECT_ID(N'dbo.usp_TransferRequest_Create')) COLLATE Latin1_General_100_BIN2) > 0 THEN 1 ELSE 0 END AS ChuDung; SELECT COUNT(*) AS DuLieuThu FROM dbo.fact_Transfer_Request WHERE RequestCode LIKE N'TR9903%'"
```

Quay lui về bản SP ở commit `d6d3ed1`, **chỉ khi API của bước 3 chưa deploy** (API mới truyền hai tham số mà bản cũ không có). Dùng `cmd /c` để giữ nguyên mã UTF-8 của file:

```powershell
cmd /c "git show d6d3ed1:database/procedures/transfer-request/usp_TransferRequest_Create.sql > %TEMP%\usp_TransferRequest_Create_d6d3ed1.sql"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "$env:TEMP\usp_TransferRequest_Create_d6d3ed1.sql"
```

## 27. F10 Báo cáo bước B1 (migration 011): mã quyền `report.view` — chờ chủ dự án sao lưu, duyệt và chạy

Gói module M15 (chủ dự án duyệt 20/11/2026), BR-75, `AC-RPT-00.4`. Migration chỉ THÊM 4 dòng `sys_Role_Permission` (`report.view` cho ADMIN, PLANNER, FACTORY, VIEWER; ma trận 77 → 81 dòng); không thêm bảng, cột, ràng buộc, chỉ mục, không đổi SP. Vai trò tự tạo không được gán (ADMIN tick ở màn Phân quyền nếu cần). Chạy lại được (`NOT EXISTS`). Mã server cũ vẫn chạy được sau migration (mã quyền lạ bị `resolvePermissions` bỏ qua); mã server mới cần migration để PLANNER, FACTORY, VIEWER thấy trang Báo cáo (ADMIN có ngay, BR-58). Kết nối lấy từ biến môi trường `SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`.

```powershell
sqlcmd -C -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'<đường dẫn sao lưu>\PremixTrack_V3_truoc_011.bak' WITH COPY_ONLY, INIT, CHECKSUM"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/011_report_permission.sql
```

Kiểm tra sau khi chạy (chỉ đọc; ADMIN 36, PLANNER 25, FACTORY 12, VIEWER 8):

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT RoleCode, COUNT(*) AS Quyen FROM dbo.sys_Role_Permission WHERE RoleCode IN (N'ADMIN', N'PLANNER', N'FACTORY', N'VIEWER') GROUP BY RoleCode"
```

Hoàn tác:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "DELETE FROM dbo.sys_Role_Permission WHERE PermissionCode = N'report.view'"
```

## 28. Tên viết tắt NCC (migration 012, Q-130) — chờ chủ dự án sao lưu, duyệt và chạy

`AC-ADM-05.6` → `.8`, `AC-SUP-06.16`, `AC-SUP-07.11`. Migration THÊM cột `dim_Supplier.ShortName`, `CK_dim_Supplier_ShortName` và chỉ mục duy nhất có lọc `UX_dim_Supplier_ShortName`; dữ liệu cũ không đổi (mọi NCC để NULL). Chạy lại được. Thứ tự: sao lưu → migration 012 → SP mới → các SP đã sửa → kiểm tra → `test:db`. Chạy từ thư mục gốc repo; `-f 65001` để giữ tiếng Việt.

```powershell
sqlcmd -C -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'<đường dẫn sao lưu>\PremixTrack_V3_truoc_012.bak' WITH COPY_ONLY, INIT, CHECKSUM"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/012_supplier_short_name.sql
```

SP mới và 6 SP đã sửa (mỗi file là `CREATE OR ALTER`, chạy lại được):

```powershell
foreach ($f in 'supplier/usp_Supplier_UpdateShortName','supplier/usp_Supplier_List','delivery-plan/usp_DeliveryPlan_GetWeek','delivery-plan/usp_DeliveryPlan_PoOptions','purchase-request/usp_PurchaseRequest_List','purchase-request/usp_PurchaseRequest_GetForExport','position/usp_Position_LoadSnapshot') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra sau khi chạy (chỉ đọc; kỳ vọng 4 thành phần cùng có):

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -Q "SELECT (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.dim_Supplier') AND name = N'ShortName') AS Cot, (SELECT COUNT(*) FROM sys.check_constraints WHERE name = N'CK_dim_Supplier_ShortName') AS Chk, (SELECT COUNT(*) FROM sys.indexes WHERE name = N'UX_dim_Supplier_ShortName' AND has_filter = 1) AS Idx, (SELECT COUNT(*) FROM sys.procedures WHERE name = N'usp_Supplier_UpdateShortName') AS Sp"
```

Sau đó chạy `npm run test:db` ở `server/` (cần `server/.env` trỏ đúng `PremixTrack_V3`). Hoàn tác (chỉ khi chưa có tên viết tắt nào cần giữ), trong một transaction:

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -Q "DROP INDEX UX_dim_Supplier_ShortName ON dbo.dim_Supplier; ALTER TABLE dbo.dim_Supplier DROP CONSTRAINT CK_dim_Supplier_ShortName; ALTER TABLE dbo.dim_Supplier DROP COLUMN ShortName"
```

Nếu hoàn tác, đưa 6 SP đã sửa về bản trước (`git show origin/dev~:database/procedures/...`) vì chúng đã tham chiếu `ShortName`.
