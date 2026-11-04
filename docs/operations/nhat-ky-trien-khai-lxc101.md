# Nhật ký triển khai PremixTrack V3 lên LXC 101

Mục đích: ghi lại toàn bộ quá trình đưa bản 3 lên máy chủ (từ chuẩn bị LXC 101 đến chạy thật) để làm tư liệu cho báo cáo đồ án. Ghi theo thứ tự thời gian, mỗi mục có **việc đã làm**, **vì sao**, **kết quả**. Không ghi mật khẩu, token, JWT secret, chuỗi kết nối, địa chỉ IP nội bộ (dùng `<IP LXC 101>`).

Người ghi: phiên điều phối. Cập nhật dần; mục có dấu `[CHỜ]` là việc chưa xong.

## 1. Bối cảnh và quyết định

| Hạng mục | Quyết định | Lý do |
|---|---|---|
| Nơi chạy | LXC 101 (Debian, Docker) trên Proxmox, cùng máy với bản FE cũ | Đã có Docker, đủ RAM (khoảng 2 GiB còn trống) |
| Cổng host | `3003` (map `3003:3000`) | Cổng 3000 đang dùng cho FE; 3003 trống; số 3 khớp chữ "v3" |
| Thư mục chạy | `/opt/premixtrack_v3` | Tách riêng khỏi FE (`/opt/premixtrack`) |
| Thư mục nhập dữ liệu | `/opt/DataImport_premixtrack_v3`, mount vào `/app/storage_data` | Đường dẫn trong container: `IMPORT_RAW_DIR=/app/storage_data/imports` |
| Thư mục xuất | Không cần | File Excel đề nghị mua được tạo trong bộ nhớ rồi trả về trình duyệt; thư mục `/opt/DataExport_premixtrack_v3` đã tạo nhưng không dùng |
| Tên miền | `premixv3.dangbacnam.site` qua Cloudflare Tunnel (LXC 100) | Chủ dự án chọn |
| Cách kiểm Docker | Job build trên GitHub (`docker-build-check`) | Máy dev không có Docker, không có WSL |
| Dữ liệu thử | Giữ lại cho các lần test, dọn trước khi mở công khai | Chủ dự án quyết định |

## 2. Dòng thời gian

### 04/11/2026

1. **Kiểm tra hạ tầng (chỉ đọc).** Duyệt Proxmox 9.2.2 bằng phiên đăng nhập sẵn của chủ dự án, chỉ xem. LXC 100: cổng vào Cloudflare/Tailscale. LXC 101: chạy Docker (FE + các dịch vụ khác), RAM 3 GiB. LXC 102: SQL Server chạy trong Docker. Cổng đang dùng trên LXC 101: 3000, 3001, 7575, 8000, 8080, 8081, 8089, 8888, 9443; cổng 3003 trống. Ghi nhận: swap LXC 101 và LXC 102 đã cao (khoảng 61% và 85%), ổ `local-lvm` 71,8%.
2. **Deploy 1: server phục vụ giao diện (PR #65, `cbe4b1f`).** Server NestJS phục vụ luôn bản build React qua biến `WEB_DIST_DIR`, để chỉ cần một container. Thêm kiểm thử e2e. Lý do: gọn hơn chạy hai dịch vụ và không cần Nginx.
3. **Deploy 2: Docker và CI kiểm build (PR #66, `308c3f8`).** Thêm `Dockerfile` (4 giai đoạn, `node:24-alpine`, chạy bằng uid 1001, có healthcheck), `docker-compose.yml` (dự án `premixtrack-v3`, container `premixtrack-v3-app`, giới hạn RAM 1024 MB, các biến bắt buộc `JWT_SECRET`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`), `.dockerignore`, `.gitattributes` (ép LF cho file shell/Docker) và workflow `docker-build-check.yml` chạy trên GitHub. Lý do dùng GitHub: máy dev không có Docker.
4. **Dọn Build Cache của Docker trên LXC 101.** Chủ dự án chạy `docker builder prune` giữ lại 7 ngày, lấy lại khoảng 7,5 GB. Lý do: ổ chỉ còn khoảng 12 GB trống, một lần build V3 cần thêm nhiều GB.
5. **Tạo thư mục.** `/opt/premixtrack_v3`, `/opt/DataImport_premixtrack_v3` (chủ 1001:1001, vì container ghi file bằng uid 1001), `/opt/actions-runner-v3`.
6. **Cài runner GitHub cho V3.**
   - Phát hiện: runner FE chạy bằng **root** (host không có user uid 1001; số 1001 chỉ là uid của user `node` trong container). GitHub từ chối đăng ký runner bằng root, và runner root điều khiển được cả máy, nên V3 dùng user riêng.
   - Tạo user `runnerv3` với uid cố định **1300**, thêm vào nhóm `docker`. Lý do chọn uid cố định: nếu để mặc định, user mới nhận uid 1001 và sẽ sở hữu thư mục runner FE (nơi root chạy mã) — rủi ro leo thang quyền.
   - Giao `/opt/actions-runner-v3` và `/opt/premixtrack_v3` cho `runnerv3`.
   - Tải runner 2.338.2, đăng ký vào repo `425000218/PremixTrack_V3`, tên `lxc101-v3`, nhãn `premixtrack-v3`; cài thành dịch vụ `actions.runner.425000218-PremixTrack_V3.lxc101-v3`.
   - Kết quả: dịch vụ `active (running)`; GitHub báo `online`, `busy: false` (Idle). Lỗi nhỏ gặp trên đường: quên `tar xzf` và lệnh `config.sh` bị xuống dòng (đã sửa, chạy lại đúng).
   - Lưu ý bảo mật: token đăng ký bị dán vào chat; token chỉ đăng ký runner, hết hạn sau khoảng 1 giờ và đã dùng xong.
7. **SQL login của ứng dụng.** Chủ dự án dùng login `premixtrack_v3_app` cho ứng dụng (khác login chỉ đọc dùng để kiểm tra).

8. **Chuẩn bị `.env` production.** Đối chiếu `.env` local với `server/.env.example` và `docker-compose.yml` (`env_file: .env` nên mọi dòng đều vào container). Quyết định: bỏ các biến `DB_TEST_*` và `DB_READONLY_*` (login test và login chỉ đọc, container không cần); thêm `NODE_ENV=production`, `TRUST_PROXY=1`, `COOKIE_SECURE=true`, `IMPORT_RAW_DIR=/app/storage_data/imports`; tạo `JWT_SECRET` mới cho production, không dùng lại khóa dev. Chỉ ghi tên biến, không ghi giá trị.
9. **Rà Cloudflare Tunnel hiện có.** Tunnel đang publish 12 hostname, mỗi hostname trỏ về một cổng nội bộ; FE là `premix` → cổng 3000. V3 sẽ thêm `premixv3.dangbacnam.site` → HTTP, cổng 3003, sau khi container chạy ổn. Ghi nhận rủi ro ngoài phạm vi V3: nhiều dịch vụ quản trị (Proxmox, Portainer, quản lý CSDL, quản lý file, truy cập từ xa) đang công khai; đề xuất bật Cloudflare Access (đăng nhập bằng email) cho các hostname đó và cho `premixv3` trong thời gian nghiệm thu.

10. **Tạo `.env` production trên LXC 101.**
    - Cách làm: bản `.env` đã sửa lưu ở thư mục ngoài repo trên máy dev; tạo file rỗng đúng quyền bằng `install -m 600 -o runnerv3 -g runnerv3 /dev/null /opt/premixtrack_v3/.env`, rồi mở `nano` và dán nội dung.
    - Vì sao không dùng File Browser: gặp `403 Forbidden` khi mở `/opt/premixtrack_v3`. Đó là đúng thiết kế, vì thư mục thuộc `runnerv3` và File Browser chạy bằng user khác; không mở quyền rộng (`chmod 777`) cho thư mục chứa mật khẩu.
    - Kết quả: `-rw------- runnerv3 runnerv3`, 384 byte. Đối chiếu tên biến bằng `cut -d= -f1` (chỉ in tên, không in giá trị): đủ 13 biến cần có, không có `DB_TEST_*`, `DB_READONLY_*`. Chưa kiểm được giá trị (đúng/sai) cho tới khi container chạy và `/api/v1/health` báo kết nối database.
    - Bản sao lưu `.env` giữ ngoài repo và ngoài `/opt/premixtrack_v3` (workflow `rsync --delete` sẽ xóa file lạ trong thư mục chạy).
11. **Viết workflow deploy chạy tay và tài liệu (nhánh `chore/deploy-ci`).**
    - Việc đã làm: `.github/workflows/deploy.yml` (chỉ `workflow_dispatch`, input `ref`, chạy trên runner `premixtrack-v3`; `rsync -a --delete` giữ `.env`; kiểm 6 biến bắt buộc chỉ in có/thiếu; gắn `:prev` cho image cũ; `docker compose -p premixtrack-v3 up -d --build`; chờ khoảng 90 giây rồi kiểm health và trang chủ; cuối job in `docker image ls` và `docker stats`). Cập nhật `docs/operations/deploy.md` (mục 7.1 thư mục và quyền thật, 7.2 chạy tay, 7.3 quay lui) và `local-development.md`.
    - Vì sao: bản 3 chưa có đường deploy lặp lại được; chạy tay (quyết định D3) để sau đóng băng code không deploy ngoài ý muốn. Dùng `.env` đã có trên máy chủ thay vì secret để không đưa chuỗi kết nối lên GitHub.
    - Kết quả: workflow chưa chạy thật (`NOT_RUN`, cần runner); chủ dự án chạy sau khi PR được merge.

## 3. Việc còn lại `[CHỜ]`

- Kiểm `PremixTrack_V3` trên LXC 102 (schema, stored procedure, migration); sao lưu vào `/var/opt/mssql/backups/` trước khi ghi.
- Viết `deploy.yml` chạy tay và tài liệu (task deploy 3+4); chạy deploy lần đầu.
- Tạo tài khoản ADMIN thật, khóa hoặc đổi các tài khoản demo.
- Cấu hình Cloudflare Tunnel `premixv3.dangbacnam.site` trỏ về cổng 3003.
- Đo thật: số lớp proxy (`TRUST_PROXY`), RAM của container.
- Dọn dữ liệu thử trước khi mở công khai; thu hồi các token GitHub từng lộ trong ghi chú Proxmox.
