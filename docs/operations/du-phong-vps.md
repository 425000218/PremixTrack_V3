# Dự phòng khi máy chủ nhà mất điện: dựng PremixTrack bản 3 trên VPS thuê theo giờ (phương án A)

Trạng thái: **kế hoạch, chưa diễn tập** (21/12/2026, chủ dự án chọn phương án A). Mục đích: khi NUC (Proxmox, LXC 100/101/102) không chạy được, ví dụ khu vực mất điện đúng ngày báo cáo, vẫn có một bản chạy online để demo. Đây **không** thay production: VPS chỉ bật vài giờ đến vài ngày rồi xóa.

Không ghi IP, mật khẩu, token tunnel, chuỗi kết nối vào file này, commit hay PR (repo PUBLIC). Mọi giá trị trong `<...>` là chỗ điền ở máy chủ hoặc trong ghi chú riêng của chủ dự án. Mọi lệnh ghi lên SQL Server (kể cả SQL Server trên VPS) do chủ dự án chạy hoặc duyệt từng lệnh.

## 1. Kiến trúc

```
Internet ──HTTPS──> Cloudflare (premixv3backup.dangbacnam.site, tunnel "premix-vps")
                        │  kết nối ra từ VPS, không mở cổng vào
                        ▼
VPS (Ubuntu x86_64, Docker Compose, project premixtrack-v3-vps)
   ├─ cloudflared ──http──> app:3000   (premixtrack-v3-app, build từ repo này, như production)
   ├─ app ──TCP 1433 trong mạng Docker──> mssql (SQL Server 2022 Express, CSDL PremixTrack_V3 restore từ .bak)
   └─ erp-mock (tùy chọn, mục 6): MOCK_SV, app gọi http://erp-mock:4100
```

- **Một máy, không mở cổng nào ra Internet** ngoài SSH: SQL Server và app chỉ nghe trong mạng Docker; cloudflared tự kết nối ra Cloudflare.
- Code giống hệt production: clone repo này ở **đúng SHA đang chạy production** (đọc ở dòng trạng thái của `docs/tien-do.md`; lúc viết là `f6e720c3336e4242025cbb81b94801fd98a49d21`).
- Dữ liệu là **bản chụp** của `PremixTrack_V3` lúc sao lưu. Ghi trên VPS (tạo TO, nạp file khi demo) không chảy ngược về NUC; khi NUC chạy lại thì bỏ dữ liệu VPS.
- Không dùng workflow `deploy.yml` và không đăng ký runner trên VPS: workflow gắn với runner ở LXC 101. VPS dựng tay theo mục 4.

## 2. Gói VPS và chi phí

| Mục | Chọn |
|---|---|
| Nhà cung cấp | Vultr hoặc DigitalOcean, vùng Singapore (tính tiền theo giờ) |
| Cấu hình | x86_64 (image SQL Server không chạy ARM), Ubuntu 24.04 LTS. **8 GB RAM khuyến nghị**; 4 GB chạy được với dữ liệu demo nhưng sát (SQL Server ~2 GB, app trần 1,5 GiB, build image cần thêm) |
| Giá tham khảo (bảng so sánh 11/12/2026) | 4 GB: Vultr $20/tháng, DigitalOcean $24; 8 GB: Vultr $40, DigitalOcean $48. Quy đổi giờ: ~$0,03 (4 GB), ~$0,055 (8 GB). Kiểm lại giá ở trang nhà cung cấp |
| Chi phí dự kiến | Diễn tập 3–4 giờ: dưới $0,25. Bật hôm trước + ngày báo cáo (~48 giờ, 8 GB): ~$2,7 |

**Tắt máy (power off) vẫn bị tính tiền.** Chỉ **xóa (destroy)** VPS mới dừng tính phí (mục 8). Tín dụng cho tài khoản mới hoặc GitHub Student Developer Pack có thể phủ toàn bộ; điều kiện đổi theo thời điểm.

## 3. Chuẩn bị khi NUC còn chạy (làm trước, không chờ đến lúc mất điện)

Khi NUC đã tắt thì không lấy được bản sao lưu. Các bước P1–P4 phải xong trước ngày báo cáo; P1 làm lại sát ngày (ví dụ tối hôm trước) để dữ liệu mới nhất.

**P1. Sao lưu `PremixTrack_V3` (LXC 102, lệnh ghi, chủ dự án chạy):**
```sql
BACKUP DATABASE PremixTrack_V3
  TO DISK = N'/var/opt/mssql/backups/PremixTrack_V3_du_phong_<yyyymmdd>.bak'
  WITH COPY_ONLY, CHECKSUM, INIT;
RESTORE VERIFYONLY FROM DISK = N'/var/opt/mssql/backups/PremixTrack_V3_du_phong_<yyyymmdd>.bak' WITH CHECKSUM;
```
- `COPY_ONLY`: không làm lệch chuỗi sao lưu đang có. Đường dẫn là đường dẫn **trong container Linux** (deploy.md D2: ghi `D:\…` báo thành công mà không có file).
- Chép file ra: `docker cp <container SQL>:/var/opt/mssql/backups/PremixTrack_V3_du_phong_<yyyymmdd>.bak .` trên LXC 102, rồi `scp` về máy cá nhân, lưu thêm một bản ở Google Drive **riêng tư**. File `.bak` có hash mật khẩu tài khoản: **không** đưa vào repo, không chia sẻ link công khai.

**P2. Ba file cấu hình riêng tư** (soạn sẵn ở máy cá nhân, **không** vào repo). Tên biến theo `server/.env.example`; khác production ở các dòng nêu dưới:

`.env` (cho app):
- Chép từ `.env` production (`/opt/premixtrack_v3/.env` trên LXC 101), rồi sửa:
- `DB_HOST=mssql`, `DB_NAME=PremixTrack_V3`, `DB_ENCRYPT=false`, `DB_TRUST_SERVER_CERTIFICATE=true`.
- `DB_PASSWORD=<mật khẩu mới cho login ứng dụng trên VPS>` (đặt mới, không dùng lại mật khẩu production).
- `JWT_SECRET=<chuỗi ngẫu nhiên mới ≥ 32 ký tự>` (khác production: phiên đăng nhập hai nơi không dùng lẫn).
- `TRUST_PROXY=1` (một lớp proxy là cloudflared), `IMPORT_RAW_DIR=/app/storage_data/imports`.
- `SNAPSHOT_EXPORT_DIR=` để trống (tắt lưu ảnh Chụp lịch trên server; chức năng chụp ảnh tải về vẫn chạy). Muốn giữ như production thì thêm volume tương ứng.
- Nguồn ERP: chỉ giữ nguồn chạy được trên VPS (mục 6); bỏ `erp-lan` (IP LAN nhà không tới được) và `erp-cloudflare` nếu MOCK_SV trên NUC cũng tắt.

`.env.mssql`:
- `ACCEPT_EULA=Y`, `MSSQL_PID=Express`, `MSSQL_SA_PASSWORD=<mật khẩu SA mạnh, chỉ dùng trên VPS>`, `MSSQL_MEMORY_LIMIT_MB=2048`.

`.env.tunnel`:
- `TUNNEL_TOKEN=<token của tunnel premix-vps, P3>`.

**P3. Cloudflare (bảng Zero Trust → Networks → Tunnels):**
1. Tạo tunnel mới tên `premix-vps`, loại cloudflared, môi trường Docker; chép **token** vào `.env.tunnel`. Không dùng tunnel của LXC 100.
2. Public Hostname: `premixv3backup.dangbacnam.site` → Service `HTTP` → `app:3000` (tên service trong compose).
3. Nếu `premixv3.dangbacnam.site` đang có chính sách **Cloudflare Access** thì thêm cùng chính sách cho hostname backup.
4. App không gắn với tên miền (không có biến URL/CORS; giao diện và API cùng origin, cookie theo host), nên đổi tên miền không phải sửa code.

**P4. Tài khoản VPS:** đăng ký Vultr hoặc DigitalOcean, thêm **SSH key** (không dùng mật khẩu root), bật tường lửa của nhà cung cấp: vào chỉ cổng 22 (giới hạn IP nhà nếu được). Chưa cần tạo máy.

## 4. Dựng VPS (khoảng 45–90 phút lần đầu)

**D1. Tạo máy:** Ubuntu 24.04 x86_64, 8 GB (hoặc 4 GB), vùng Singapore, gắn SSH key và tường lửa P4.

**D2. Cài Docker và swap** (SSH vào VPS):
- Cài Docker Engine và plugin Compose theo hướng dẫn chính thức cho Ubuntu ở docs.docker.com (kho `apt` của Docker).
- Với gói 4 GB, thêm swap 4 GB để build image không bị hết bộ nhớ: `fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`.

**D3. Lấy code đúng bản production:**
```bash
git clone https://github.com/425000218/PremixTrack_V3.git /opt/premixtrack_v3
cd /opt/premixtrack_v3 && git checkout <SHA production đầy đủ 40 ký tự>
mkdir -p /opt/DataImport_premixtrack_v3/imports /opt/mssql-backups
chown -R 1001:1001 /opt/DataImport_premixtrack_v3 && chmod 750 /opt/DataImport_premixtrack_v3
chown 10001:0 /opt/mssql-backups
```
uid 1001 là user trong container app (Dockerfile); uid 10001 là user `mssql` trong image SQL Server.

**D4. Chép ba file P2** vào `/opt/premixtrack_v3/` (`scp`), rồi `chmod 600 .env .env.mssql .env.tunnel`.

**D5. Tạo `/opt/premixtrack_v3/docker-compose.vps.yml`** (chỉ trên VPS, tách khỏi `docker-compose.yml` của LXC 101):
```yaml
name: premixtrack-v3-vps

services:
  mssql:
    image: mcr.microsoft.com/mssql/server:2022-latest
    env_file: [.env.mssql]
    volumes:
      - mssql-data:/var/opt/mssql
      - /opt/mssql-backups:/var/opt/mssql/backups
    mem_limit: 2560m
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P \"$$MSSQL_SA_PASSWORD\" -Q 'SELECT 1' -b -o /dev/null"]
      interval: 15s
      timeout: 5s
      retries: 10
      start_period: 30s

  app:
    image: premixtrack-v3-app:latest
    build: { context: ., dockerfile: Dockerfile }
    env_file: [.env]
    volumes:
      - /opt/DataImport_premixtrack_v3:/app/storage_data
    depends_on:
      mssql: { condition: service_healthy }
    mem_limit: 1536m
    restart: unless-stopped
    logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }

  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run
    env_file: [.env.tunnel]
    depends_on: [app]
    restart: unless-stopped

volumes:
  mssql-data:
```
- **Không có mục `ports`** ở dịch vụ nào: Docker mở cổng thì đi vòng qua `ufw`, nên không mở là cách chắc nhất.
- Mật khẩu SA chỉ nằm trong `.env.mssql`, app không nhận được.
- Đường dẫn `sqlcmd` trong image (`/opt/mssql-tools18`) và healthcheck: **kiểm khi diễn tập** (mục 7); sai thì sửa lại tài liệu này.

**D6. Chạy SQL Server và restore (lệnh ghi, chủ dự án chạy):**
```bash
cd /opt/premixtrack_v3
docker compose -f docker-compose.vps.yml up -d mssql
# chép .bak từ máy cá nhân lên VPS: scp <file .bak> <user>@<VPS>:/opt/mssql-backups/
docker compose -f docker-compose.vps.yml exec mssql /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -f 65001
```
`sqlcmd` không kèm `-P` sẽ hỏi mật khẩu (không hiện trên màn hình, không vào lịch sử shell). Trong `sqlcmd`:
```sql
RESTORE FILELISTONLY FROM DISK = N'/var/opt/mssql/backups/<file .bak>';
GO
-- Thay <data>, <log> bằng cột LogicalName vừa in
RESTORE DATABASE PremixTrack_V3 FROM DISK = N'/var/opt/mssql/backups/<file .bak>'
  WITH MOVE N'<data>' TO N'/var/opt/mssql/data/PremixTrack_V3.mdf',
       MOVE N'<log>'  TO N'/var/opt/mssql/data/PremixTrack_V3_log.ldf',
       CHECKSUM, RECOVERY;
GO
-- Login ứng dụng: restore mang theo USER trong CSDL nhưng LOGIN nằm ở instance, nên phải tạo lại và nối
CREATE LOGIN [<login ứng dụng>] WITH PASSWORD = N'<DB_PASSWORD trong .env>', DEFAULT_DATABASE = PremixTrack_V3, CHECK_POLICY = ON;
GO
USE PremixTrack_V3;
ALTER USER [<user ứng dụng>] WITH LOGIN = [<login ứng dụng>];
GO
-- Kiểm: không còn user mồ côi, mức tương thích 150
SELECT dp.name FROM sys.database_principals dp
  LEFT JOIN sys.server_principals sp ON dp.sid = sp.sid
  WHERE dp.type = 'S' AND dp.principal_id > 4 AND sp.sid IS NULL;
SELECT compatibility_level FROM sys.databases WHERE name = 'PremixTrack_V3';
GO
```
- Tên login và user ứng dụng là tên đang dùng ở production (xem `DB_USER` trong `.env`); không ghi vào repo.
- Mức tương thích phải là **150** (G10); restore giữ nguyên mức của CSDL gốc. Login ứng dụng chỉ có quyền `EXECUTE` trên `dbo` như production (quyền nằm trong CSDL nên restore đã mang theo).
- Không tạo `PremixTrackDB` hay `PremixTrack_DB` trên VPS.

**D7. Build và chạy app, tunnel:**
```bash
docker compose -f docker-compose.vps.yml up -d --build
docker compose -f docker-compose.vps.yml ps
docker compose -f docker-compose.vps.yml exec app node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>r.text()).then(console.log)"
```
Health phải có `database.status` là `UP` và `compatibilityLevel` 150. Gói 4 GB: nếu build bị dừng vì thiếu bộ nhớ thì `stop mssql`, build riêng `up -d --build app`, rồi bật lại `mssql`.

## 5. Kiểm sau khi dựng (ghi PASS/FAIL/NOT_RUN)
- `https://premixv3backup.dangbacnam.site/api/v1/health`: `UP`, 150.
- Mở trang chủ, đăng nhập, F5 ở `/position` giữ phiên (cookie `pt_refresh` có `Secure; HttpOnly; SameSite=Strict`), đăng xuất.
- Số liệu khớp NUC: cùng ngày chốt, mở một cặp quen (ví dụ VL2 · 2300401) xem vị thế, dự phóng, kế hoạch giao giống production lúc sao lưu.
- Đổi VI/EN, sáng/tối.
- Nếu có MOCK_SV (mục 6): "Lấy từ ERP" với nguồn `erp-mock` chạy được; nguồn `erp-offline` báo "Không kết nối được ERP" (dùng để demo mất kết nối).
- `docker stats --no-stream`: RAM của `mssql` và `app` nằm trong trần.

## 6. MOCK_SV (tùy chọn, cần khi demo nạp từ ERP, tạo TO, đề nghị mua)
Production dùng `ERP_WRITE_SOURCE=erp-mock` và nguồn `http://erp-mock:4100` (`docs/operations/erp-nguon.md`). Trên VPS:
1. Clone repo MOCK_SV đúng commit đang chạy trên LXC 101, dựng theo README của repo đó, cùng **mạng Docker** với app: tạo `docker network create premix-net`, khai `networks: [premix-net]` (external) cho `app` và cho dịch vụ MOCK_SV, đặt tên dịch vụ hoặc alias là `erp-mock`.
2. Khóa `X-API-Key` đặt mới, ghi vào `.env` của MOCK_SV và `ERP_SOURCE_ERP_MOCK_KEY` của app.
3. Dữ liệu MOCK_SV (nếu có lưu trạng thái) sao lưu theo cách của repo đó ở bước P1.
Không cần demo ERP thì bỏ qua mục này và bỏ các biến `ERP_*` khỏi `.env`: nút ERP tự ẩn.

## 7. Diễn tập (nên làm một lần ngay, trước ngày báo cáo)
1. Làm P1 → P4, D1 → D7, mục 5; ghi thời gian từng bước.
2. Ghi lại chỗ tài liệu này sai hoặc thiếu (đường dẫn `sqlcmd`, tên logical file, lệnh cài Docker) và sửa ngay trong PR tiến độ kế tiếp.
3. Xóa VPS (mục 8). Giữ tunnel `premix-vps` và ba file P2 cho lần thật.

Kết quả diễn tập ghi vào `docs/tien-do.md`; đến khi diễn tập xong, phương án này còn `NOT_RUN`.

## 8. Ngày báo cáo và sau đó
**Khi NUC không chạy:**
- **Cách 1 (đơn giản):** dùng `https://premixv3backup.dangbacnam.site`, báo hội đồng đây là địa chỉ dự phòng.
- **Cách 2 (giữ link trong báo cáo, slide):** ở Cloudflare, xóa Public Hostname `premixv3.dangbacnam.site` khỏi tunnel của LXC 100, thêm vào tunnel `premix-vps` trỏ `app:3000`. Mất vài phút. Một hostname chỉ trỏ được tới một tunnel tại một thời điểm.

**Khi NUC chạy lại:**
1. Nếu đã dùng Cách 2: trả `premixv3.dangbacnam.site` về tunnel LXC 100, kiểm health qua tên miền.
2. **Xóa (destroy) VPS** ở trang nhà cung cấp; kiểm danh sách máy, ổ đĩa, snapshot không còn mục nào tính phí. Dữ liệu và `.bak` trên VPS mất theo máy (chủ ý).
3. Giữ tunnel `premix-vps` (không chạy thì không tốn gì). Nếu nghi token lộ thì xóa tunnel, lần sau tạo lại.

## 9. Rủi ro
| Rủi ro | Cách giảm |
|---|---|
| `.bak` cũ hơn dữ liệu NUC | Làm lại P1 sát ngày báo cáo |
| User CSDL mồ côi sau restore, app báo `database.status` DOWN | Bước `CREATE LOGIN` + `ALTER USER … WITH LOGIN` ở D6 và truy vấn kiểm |
| Hết RAM khi build trên gói 4 GB | Swap 4 GB (D2), build khi `mssql` tạm dừng, hoặc chọn gói 8 GB |
| Lộ SQL Server ra Internet | Không khai `ports`; tường lửa nhà cung cấp chỉ mở 22 |
| Quên xóa VPS, mất tiền theo tháng | Mục 8 bước 2; đặt nhắc lịch ngay khi tạo máy |
| Internet ở nơi báo cáo hỏng | Phương án A vẫn cần mạng; cân nhắc thêm bản chạy trên laptop (ngoài phạm vi tài liệu này) |
| Tài khoản demo mật khẩu yếu trên một tên miền mới | Bật Cloudflare Access cho hostname backup (P3) |
