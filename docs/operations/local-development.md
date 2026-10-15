# Chạy trên máy dev

Đã xác minh ngày 15/10/2026 trên Windows 11, Node.js 24.18, npm 11.16, sqlcmd 16 (ODBC 17).

## 1. Cài đặt

```powershell
npm run install:all          # = npm install trong server/ và client/
copy server\.env.example server\.env   # rồi điền DB_HOST, DB_USER, DB_PASSWORD (không commit .env)
```

`server/.env` để trống `DB_HOST` thì server vẫn chạy, và `/api/v1/health` báo `database.status = NOT_RUN`. Server từ chối khởi động khi `DB_NAME` là `PremixTrackDB` hoặc `PremixTrack_DB`.

## 2. Lệnh

| Việc | Lệnh (ở thư mục gốc) | Lệnh trong thư mục con |
|---|---|---|
| Build server + client | `npm run build` | `server/`: `npm run build` · `client/`: `npm run build` |
| Test (domain, khung, test tĩnh SQL, e2e không cần DB) | `npm test` | `server/`: `npm test` |
| Test trên DB thật (G2, G1, G8) | `npm run test:db` | `server/`: `npm run test:db` |
| Chạy server dev (cổng 3000) | `npm run dev:server` | `server/`: `npm run start:dev` |
| Chạy client dev (cổng 5173, chuyển `/api` sang 3000) | `npm run dev:client` | `client/`: `npm run dev` |
| Chạy server bản build | | `server/`: `npm start` |
| Lint server | | `server/`: `npm run lint` |
| Xem trước lệnh SQL | `npm run db:plan` | |

Địa chỉ: API `http://localhost:3000/api/v1`, Swagger `http://localhost:3000/api/docs`, giao diện `http://localhost:5173`.

`npm run test:db` đọc `server/.env`. Nhóm test này cần một login được đọc bảng và ghi trong transaction (khai bằng `DB_TEST_USER`, `DB_TEST_PASSWORD`). Login ứng dụng chỉ có quyền `EXECUTE`. Khi chưa cấu hình DB, toàn bộ nhóm này báo `skipped`.

## 3. Tạo CSDL PremixTrack_V3 (chủ dự án duyệt, chủ dự án chạy)

Máy chủ: SQL Server 2022 Developer trên LXC 102 (Ubuntu 22.04), chỉ dùng SQL login. **Không** đụng `PremixTrackDB` (bản deploy cũ) và `PremixTrack_DB` (của GE).

Thông tin kết nối chỉ đặt trong biến môi trường của phiên PowerShell. Không ghi vào file, không dán vào chat:

```powershell
$env:SQLCMDSERVER   = '<máy chủ>,<cổng>'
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
