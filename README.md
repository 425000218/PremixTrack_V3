# PremixTrack bản 3

**Ứng dụng web theo dõi tồn kho và đặt hàng nguyên liệu premix cho doanh nghiệp sản xuất thức ăn gia súc nhiều nhà máy** · Đồ án tốt nghiệp, Trường Đại học Lạc Hồng.

Mỗi ngày người lập kế hoạch nạp bộ file Excel xuất từ ERP; hệ thống tính cho từng cặp *nhà máy × nguyên liệu* số ngày tồn kho còn dùng được, xếp vào bốn mức cảnh báo, dự phóng tồn 28 ngày, rồi gợi ý đặt mua, lập lịch giao, điều chuyển giữa nhà máy. Bản 3 xây lại theo **khung bắt buộc của giảng viên**: NestJS + SQL Server (mọi thao tác dữ liệu qua stored procedure) + React + Tailwind, Clean Architecture 3 lớp.

Bản chạy công khai: <https://premixv3.dangbacnam.site> (cần tài khoản). Số liệu trong file này đếm ngày 06/12/2026 ở commit `98bcec0`.

## Tài liệu bàn giao (đọc theo thứ tự)

| File | Nội dung |
|---|---|
| [`docs/TONG-QUAN.md`](docs/TONG-QUAN.md) | Dự án là gì, chức năng, sơ đồ chức năng, user flow, công nghệ, CSDL tóm tắt, vai trò, hiện trạng có số liệu |
| [`docs/CAU-TRUC-MA-NGUON.md`](docs/CAU-TRUC-MA-NGUON.md) | Cây thư mục, kiến trúc 3 lớp, đường đi của một request, **danh sách 99 route API** kèm quyền |
| [`docs/THIET-KE-CSDL.md`](docs/THIET-KE-CSDL.md) | ERD, **từ điển dữ liệu 28 bảng**, 97 stored procedure, vai trò của migration |
| [`docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md`](docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md) | Đặc tả nghiệp vụ (nguồn chính); quy tắc `BR-xx` ở [`docs/domain/business-rules.md`](docs/domain/business-rules.md) |

## Tính năng chính

| Mã | Chức năng |
|---|---|
| F01 | Đăng nhập, tài khoản, vai trò và quyền động, nhật ký thao tác |
| F02 | Danh mục (nhà máy, nguyên liệu, nhà cung cấp, cặp theo dõi), cấu hình chung, ngưỡng theo cặp |
| F03 | Nạp dữ liệu từ Excel: Master Data, bộ 5 file ngày chốt, Forecast; xem trước, lịch sử, cảnh báo chất lượng |
| F04 | **Vị thế tồn kho** (lõi): số ngày tồn, 4 mức cảnh báo, dự phóng 28 ngày, nhu cầu sửa tay |
| F05 | Bảng điều khiển tổng quan |
| F06 | Tồn bị khóa (khóa, mở khóa hàng chờ kiểm nghiệm) |
| F07 | Kế hoạch giao hàng theo tuần, nút "Đề xuất", chụp lịch gửi nhà cung cấp |
| F08 | Đề nghị mua, danh sách cần mua, xuất Excel |
| F09 | Đề nghị điều chuyển giữa nhà máy, khớp và tạo lệnh điều chuyển (TO) |
| F10 | 5 báo cáo: Lịch nhập, Nhập theo NCC, Tiêu hao, Biến động dự báo, Theo dõi PO |
| — | Tra cứu Điều chuyển (TO), song ngữ VI/EN, giao diện sáng/tối |

## Kiến trúc

| Phần | Công nghệ |
|---|---|
| Backend | NestJS 12, TypeScript, Node.js ≥ 24, REST `/api/v1`, Swagger `/api/docs` |
| CSDL | Microsoft SQL Server 2019+ (mức tương thích 150), TypeORM giữ kết nối, `mssql` gọi **stored procedure** `dbo.usp_<Module>_<HànhĐộng>` (97 SP) |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7, Recharts |
| Xác thực | JWT (15 phút) + refresh token cookie HttpOnly, `bcryptjs`, Helmet |
| Kiểm thử | Vitest, Supertest, oxlint |
| Đóng gói | Docker, GitHub Actions |

**Clean Architecture 3 lớp** trong mỗi module `server/src/modules/<module>/`: **Controller** (route, DTO, Guard quyền) → **Service** (use case + `domain/` là hàm thuần: công thức vị thế, mức cảnh báo, dự phóng) ← **Repository** (gọi stored procedure). Service chỉ biết interface (`ports.ts`), SQL chỉ nằm trong stored procedure và chỉ trả dữ liệu thô. Chi tiết: [`docs/CAU-TRUC-MA-NGUON.md`](docs/CAU-TRUC-MA-NGUON.md).

## Cấu trúc thư mục

```
server/        Backend NestJS: src/modules/<module>/{controllers,dto,services,domain,repositories,ports.ts}, src/common, src/database, src/cli
client/        Giao diện React: src/<màn hình>/ (position, imports, delivery-plans, ...), src/ui, src/i18n
database/      schema/ (28 bảng + ERD), seed/, procedures/ (97 SP + 17 kiểu bảng), migrations/, scripts/ (run-sql.ps1), baseline.json
docs/          Tài liệu (TONG-QUAN, CAU-TRUC-MA-NGUON, THIET-KE-CSDL, đặc tả, User Story, User Flow, Gói module, vận hành)
Dockerfile, docker-compose.yml   Đóng gói ứng dụng (không gồm SQL Server)
```

Quy trình làm việc với trợ lý lập trình AI nằm ở `AGENTS.md`, `CLAUDE.md`, `.agent/`, `.claude/`; khung bắt buộc của giảng viên ở `.skill/`. Người chỉ cần build và đọc mã không phải mở các mục này.

## Yêu cầu phần mềm

| Cần | Phiên bản | Ghi chú |
|---|---|---|
| Node.js + npm | Node **≥ 24** (`engines` trong `server/package.json`) | Cần internet khi `npm install` (thư viện `xlsx` tải từ `cdn.sheetjs.com`) |
| SQL Server | **2019 trở lên** | Schema dùng collation `Vietnamese_100_CI_AS_SC_UTF8` (có từ 2019) và mức tương thích 150; không dùng hàm riêng của 2022 |
| `sqlcmd` | Bản 16+ (ODBC 17 hoặc 18) | Script chạy với `-C -b -I -f 65001` (tin chứng chỉ, dừng khi lỗi, UTF-8) |
| PowerShell | 5.1 trở lên | Chạy `database/scripts/run-sql.ps1`; hệ điều hành khác Windows có thể tự chạy các file SQL bằng `sqlcmd` theo đúng thứ tự ở bước 1 → 4 |
| Quyền SQL Server | Một login quản trị (tạo database, tạo login) | Chỉ dùng ở bước dựng CSDL; ứng dụng chạy bằng login riêng chỉ có quyền `EXECUTE` |

## Build đầy đủ từ đầu

Các lệnh dưới đây chạy ở thư mục gốc của mã nguồn. **Dựng database mới chỉ chạy bốn bước 1 → 4; không chạy `database/migrations/`** (schema và seed đã gộp sẵn mọi migration 001 → 012; migration chỉ để nâng cấp database đã dựng từ bản cũ, xem [`docs/THIET-KE-CSDL.md`](docs/THIET-KE-CSDL.md) mục 7).

### A. Dựng cơ sở dữ liệu `PremixTrack_V3`

Khai báo kết nối của login quản trị trong phiên PowerShell hiện tại (hoặc trong `database/scripts/.env.sql`, mẫu `database/scripts/sqlcmd.example.env`; file này bị `.gitignore` chặn):

```powershell
$env:SQLCMDSERVER   = '<máy chủ>,<cổng>'    # ví dụ localhost,1433
$env:SQLCMDUSER     = '<login quản trị>'
$env:SQLCMDPASSWORD = '<mật khẩu quản trị>'
$env:PT_APP_LOGIN    = '<tên login cho ứng dụng>'     # ví dụ premixtrack_app
$env:PT_APP_PASSWORD = '<mật khẩu mạnh cho login ứng dụng>'
```

Xem trước lệnh (mặc định chỉ in, không ghi gì), rồi chạy thật từng bước bằng `-Execute`:

```powershell
npm run db:plan
```

1. Schema: tạo database `PremixTrack_V3` và 28 bảng (chỉ chạy được trên database mới):

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File database/scripts/run-sql.ps1 -Step schema -Execute
   ```

2. Login cho ứng dụng (chỉ quyền `EXECUTE` trên schema `dbo`, không đọc ghi bảng trực tiếp):

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File database/scripts/run-sql.ps1 -Step login -Execute
   ```

3. Dữ liệu khởi tạo: tham số cấu hình, 4 vai trò và quyền:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File database/scripts/run-sql.ps1 -Step seed -Execute
   ```

4. Stored procedure (17 kiểu bảng trước, rồi 97 procedure):

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File database/scripts/run-sql.ps1 -Step procedures -Execute
   ```

Script dừng ngay khi một file lỗi (`-b`) và luôn dùng `-f 65001` (file SQL là UTF-8 có chữ tiếng Việt). Có thể chạy cả bốn bước một lần bằng `-Step all -Execute`. Script từ chối chạy khi `SQLCMDDBNAME` khác `PremixTrack_V3`.

### B. Cài đặt, cấu hình, build

5. Cài thư viện của cả hai ứng dụng, tạo file cấu hình:

   ```powershell
   npm run install:all
   copy server\.env.example server\.env
   ```

   Mở `server\.env`, điền tối thiểu `DB_HOST`, `DB_PORT`, `DB_USER` và `DB_PASSWORD` (login ứng dụng ở bước 2; **không** dùng login quản trị), giữ `DB_NAME=PremixTrack_V3`. Chạy bằng `http://localhost` thì giữ `COOKIE_SECURE=false`. `JWT_SECRET` có thể để trống ở máy dev (server sinh khóa tạm; khởi động lại phải đăng nhập lại); khi triển khai thật phải đặt chuỗi ngẫu nhiên từ 32 ký tự. Ý nghĩa mọi biến: chú thích trong `server/.env.example`. **Không commit `.env`.**

6. Build server và client:

   ```powershell
   npm run build
   ```

7. Tạo tài khoản quản trị đầu tiên (chạy trong `server/`, sau khi build; hỏi mật khẩu hai lần, tối thiểu 8 ký tự, không hiện chữ, không lưu ở đâu ngoài dạng hash):

   ```powershell
   cd server
   npm run create-admin -- --username <tên đăng nhập> --full-name "<họ tên>" [--email <email>]
   cd ..
   ```

   Lệnh chỉ chạy được khi chưa có ADMIN đang hoạt động.

8. Chạy ở chế độ phát triển (hai cửa sổ terminal):

   ```powershell
   npm run dev:server    # API tại http://localhost:3000/api/v1
   npm run dev:client    # giao diện tại http://localhost:5173 (chuyển /api sang cổng 3000)
   ```

9. Kiểm tra: mở <http://localhost:3000/api/v1/health> (phải thấy trạng thái database `UP`; `NOT_RUN` nghĩa là `DB_HOST` còn trống), rồi mở <http://localhost:5173> và đăng nhập bằng tài khoản vừa tạo. Tài liệu API tương tác: <http://localhost:3000/api/docs> (Basic Auth bằng tài khoản ứng dụng có quyền `api-docs.view`; ADMIN luôn có).

### C. Nạp dữ liệu để dùng thử

CSDL mới chưa có nhà máy, nguyên liệu hay số liệu tồn. Đăng nhập bằng ADMIN, vào **Nạp dữ liệu** và nạp theo thứ tự: (1) tab **Master Data** (file `Master Data.xlsx`), (2) tab **Bộ ngày chốt** (5 file ERP của một ngày: On Hand, Inventory Movement Report, PO Pending, PO receipt, TransferOrderInquiry), (3) tab **Forecast** (file RM Usage). Luôn **Xem trước** rồi mới **Ghi**. Định dạng cột và sheet của từng file: đặc tả mục 8.4.

> **Dữ liệu mẫu:** thư mục [`database/sample/`](database/sample/README.md) có bộ file Excel tự tạo (Master Data, một bộ 5 file ngày chốt 30/10/2026, một file Forecast; khoảng 169 KB) và hướng dẫn nạp theo đúng thứ tự trên, kèm số dòng mong đợi khi Xem trước.

## Kiểm tra chất lượng

| Lệnh | Việc | Cần SQL Server? |
|---|---|---|
| `npm run build` | Build server (`nest build`) và client (`tsc -b && vite build`) | Không |
| `npm test` | Test của server: domain, API (Supertest, kho giả), quét SQL, quét bí mật, so schema với `database/baseline.json`; 5474 ca (06/12/2026) | Không |
| `npm run lint --prefix server` | oxlint cho `server/src` và `server/tests` | Không |
| `npm run test:db` | Chạy stored procedure thật, ghi trong transaction rồi hoàn tác | **Có**: cần thêm `DB_TEST_USER`, `DB_TEST_PASSWORD` trong `server/.env` (login được đọc, ghi bảng; login ứng dụng chỉ có `EXECUTE` nên không dùng được). Tạo login này là việc của người quản trị SQL Server, chỉ ở máy phát triển; chi tiết ở `docs/operations/local-development.md` mục 2 |
| `node database/scripts/gen-data-dictionary.mjs --check` | Kiểm `docs/THIET-KE-CSDL.md` còn khớp schema và procedure | Không |

## Docker

`Dockerfile` (4 tầng: build server, dependency production, build client, image chạy) tạo **một image chạy cả API và giao diện** trên một cổng (3000 trong container). `docker-compose.yml` chỉ chứa **ứng dụng**, **không có SQL Server**: cần một SQL Server riêng đã dựng theo phần A. Cấu hình đi qua file `.env` đặt cạnh `docker-compose.yml` (bắt buộc `JWT_SECRET`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`; tên biến như `server/.env.example`).

```powershell
docker build -t premixtrack-v3-app:latest .
docker compose -p premixtrack-v3 up -d --build
```

Cổng ngoài là `3003`, và đường dẫn thư mục nạp file trong phần `volumes` của compose là của máy chủ triển khai: đổi cho phù hợp máy của bạn. Quy trình triển khai thật: `docs/operations/deploy.md`.

## Bảo mật (tóm tắt)

- Quyền và phạm vi nhà máy kiểm **ở server** mỗi request (quyền đọc từ CSDL); giao diện chỉ ẩn nút. Mặc định từ chối khi không xác định được phạm vi.
- Mật khẩu chỉ lưu hash `bcrypt`; API không bao giờ trả mật khẩu hay hash; lỗi 500 không lộ chi tiết SQL.
- Login SQL của ứng dụng chỉ có `EXECUTE` trên stored procedure; tham số SQL luôn khai kiểu, không nối chuỗi.
- Mật khẩu, `JWT_SECRET`, chuỗi kết nối chỉ ở `.env` (bị `.gitignore` chặn, không có trong repository); `CI` chạy test quét bí mật `server/tests/unit/noSecretsInRepo.test.ts`.
- Mọi thao tác ghi quan trọng có nhật ký (ai, khi nào, làm gì, đối tượng nào); có giới hạn tần suất đăng nhập, header bảo mật (Helmet), refresh token xoay vòng trong cookie HttpOnly.
