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

12. **Cài `rsync` trên LXC 101 (04/11/2026, sau khi merge PR #67).** `deploy.yml` đồng bộ mã bằng `rsync`, nhưng Debian 13 bản tối giản của LXC 101 chưa có (`which rsync` không in gì). Phát hiện bằng cách kiểm trước khi chạy deploy lần đầu, nên không gây lượt chạy đỏ. Cài bằng `apt-get update && apt-get install -y rsync` (rsync 3.5.0, gói 502 kB, thêm khoảng 1 MB đĩa; không đụng dịch vụ đang chạy). Bài học: workflow phụ thuộc công cụ trên máy chủ thì nên liệt kê công cụ đó ở phần chuẩn bị của `deploy.md`.

13. **Chạy `deploy.yml` lần đầu (04/11/2026, 20:25 giờ VN, lượt chạy GitHub 41837915008, `ref` = `dev`, commit `3373791`).**
    - Kết quả: thành công, 4 phút 3 giây, mọi bước xanh. Bước `:prev` bỏ qua vì chưa có image cũ (đúng với lần đầu).
    - Health: `status: UP`; database `UP`, tên `PremixTrack_V3`, `compatibilityLevel` 150, `responseTimeMs` 68; múi giờ `Asia/Ho_Chi_Minh`. Trang chủ có `<div id="root"`.
    - Đo thật: RAM container 145,4 MiB trên giới hạn 1 GiB (14%) lúc nhàn rỗi; image `premixtrack-v3-app:latest` 513 MB trên đĩa (nội dung nén 95,1 MB). Số RAM chưa chịu tải; đo lại sau khi dùng vài phút rồi mới chốt `mem_limit`.
    - Ý nghĩa: `.env` đúng (login `premixtrack_v3_app` vào được `PremixTrack_V3`); SP health có trong DB. Chưa chứng minh các SP nghiệp vụ khác đủ.
    - Ghi chú: cảnh báo Node 20 của `actions/checkout@v4` do GitHub, không ảnh hưởng.

14. **Mở thử bằng IP nội bộ: trang trắng (04/11/2026).** Truy cập `http://<IP LXC 101>:3003` chỉ thấy tiêu đề tab, trang trắng. Kiểm bằng `curl` (chỉ đọc): server trả 200 và HTML đúng, tên file asset đúng; header `Content-Security-Policy` có `upgrade-insecure-requests`. Nguyên nhân: qua HTTP, trình duyệt đổi các tài nguyên con (`/assets/*.js`, `*.css`, `/theme-init.js`) sang `https://...` mà cổng 3003 không nói HTTPS nên tải thất bại. Không phải lỗi deploy; đúng thiết kế bảo mật (helmet). Cách kiểm giao diện đúng: qua HTTPS của Cloudflare Tunnel hoặc `localhost`.
    - So sánh với bản FE cũ: FE mở được bằng HTTP vì không gửi header CSP nào (web tĩnh, không có lớp bảo mật ở server); V3 có CSP đầy đủ (`script-src 'self'`, `frame-ancestors`, `object-src 'none'`, `upgrade-insecure-requests`) theo yêu cầu bảo mật của khung giảng viên. Cách mở V3 không cần HTTPS: chuyển tiếp cổng SSH rồi vào `http://localhost:3003` (localhost là bối cảnh an toàn); hoặc, nếu cần cho nhiều người trong LAN, thêm cờ cấu hình tắt riêng directive này (chưa làm, cần duyệt).
    - Kiểm giao diện bằng chuyển tiếp cổng SSH (04/11/2026, 20:50): `ssh -L 3003:localhost:3003` tới LXC 101 rồi mở `http://localhost:3003`. Kết quả: giao diện hiển thị đầy đủ (logo LHU, thanh tiện ích xanh, sidebar có nhóm Theo dõi, Kế hoạch, Dữ liệu, Cá nhân), đăng nhập được bằng tài khoản demo, trang Điều chuyển đọc dữ liệu từ DB `PremixTrack_V3` qua container. Ghi chú: user `runnerv3` không có mật khẩu và không được đặt mật khẩu (thuộc nhóm `docker`), nên dùng tài khoản quản trị sẵn có để chuyển tiếp.
    - Muốn bỏ `localhost` thì cần HTTPS: ngoài CSP còn có cookie refresh `Secure` (`COOKIE_SECURE=true`) bị trình duyệt từ chối qua HTTP với IP thường, làm mất phiên sau 15 phút. Chọn Cloudflare Tunnel (HTTPS); không làm cờ tắt CSP và cookie Secure cho LAN vì làm yếu bảo mật.
16. **Gán Cloudflare Tunnel và Access cho V3 (04/11/2026).** Chủ dự án thêm hostname `premixv3.dangbacnam.site` vào tunnel (HTTP tới cổng 3003 của LXC 101) và gắn Cloudflare Access (Zero Trust). Kiểm từ ngoài bằng `curl` không đăng nhập: `/`, `/api/v1/health`, `/api/docs` đều trả `302` về trang đăng nhập Access của Cloudflare, nghĩa là không đường nào lọt tới container khi chưa qua Access. `[CHỜ]` chủ dự án kiểm trên trình duyệt (qua Access rồi đăng nhập V3, HTTPS hiển thị đầy đủ, làm mới phiên sau 15 phút) và đo `TRUST_PROXY` thật (đăng nhập sai vài lần, xem IP trong nhật ký truy cập phải là IP máy khách).
15. **Cảnh báo Node.js 20 của GitHub Actions.** `actions/checkout@v4` target Node 20, GitHub ép chạy Node 24; job vẫn xanh. Không cần sửa ngay; nâng phiên bản action khi dọn workflow (áp cho `ci.yml`, `docker-build-check.yml`, `deploy.yml`).

17. **Kiểm `PremixTrack_V3` trên LXC 102, chỉ đọc (04/11/2026, khoảng 21:10).**
    - Cách làm: login chỉ đọc `claude_user_V3`; ghi truy vấn vào file `.sql` ngoài repo rồi chạy `sqlcmd -i` từ máy dev. Lý do: dán nhiều dòng vào dấu nhắc `sqlcmd` tương tác (cả console Proxmox lẫn SSH) làm rơi ký tự; mật khẩu nhập bằng `Read-Host -AsSecureString` gán vào biến môi trường tạm rồi xóa, không vào lịch sử hay chat. Lần chạy đầu `Login failed` vì `sqlcmd` không hỏi mật khẩu khi dùng `-i` (gửi mật khẩu rỗng).
    - Kết quả: DB `PremixTrack_V3`, compat **150**; **74 SP** `usp_*` (khớp tên từng cái với 74 file ở `database/procedures/`; con số 75 trong brief là số cũ); **17** kiểu bảng TVP; 26 bảng.
    - Quyền `premixtrack_v3_app`: chỉ `CONNECT` (DATABASE) và `EXECUTE` (SCHEMA `dbo`); không thuộc role DB nào (không `db_owner`, không `db_datareader`). Đúng nguyên tắc least privilege và "mọi thao tác dữ liệu qua SP".
    - Vai trò có ADMIN, FACTORY, PLANNER, VIEWER. Tài khoản: `admin` (ID 85, tạo 17/10 ở máy dev, cùng DB này), `demo_planner`, `demo_factory`, `demo_viewer` (hoạt động), `zz_rt_27379`, `zz_i18n_qa1` (đã khóa từ trước).
    - Phát hiện: `create-admin` (`usp_Auth_CreateInitialAdmin`) **từ chối** khi đã có ADMIN hoạt động (`THROW 50409`), nên không dùng cho DB này; xử lý tài khoản đi qua màn Tài khoản của ứng dụng (qua `usp_User_*`, có nhật ký), không cần lệnh ghi SQL thô, không cần sao lưu thêm.
18. **Đổi mật khẩu `admin`, khóa tài khoản, kiểm giao diện và đo `TRUST_PROXY` (04/11/2026, 21:32 → 21:36).**
    - Chủ dự án làm trên giao diện: đổi mật khẩu `admin` (nhật ký `auth.change-password` 21:33), khóa `demo_planner`, `demo_factory`, `demo_viewer`. Kiểm lại trên Chrome của chủ dự án (qua Cloudflare Access): `/users` và `/audit` hiển thị đầy đủ; `admin` hoạt động, 5 tài khoản còn lại **Đã khóa**; nhật ký 438 dòng.
    - Hành vi đúng thiết kế ghi nhận: `user.lock` trên chính `admin` **thất bại** (không tự khóa mình); `user.delete` trên `zz_i18n_qa1` **thất bại** (tài khoản đã có lịch sử, không xóa cứng; giữ trạng thái khóa).
    - **Đo `TRUST_PROXY`: giữ `1`.** Cột IP trong nhật ký, kể từ 21:00 qua Cloudflare, là IPv6 dân dụng của máy khách (`2402:800:...`), không phải IP cloudflared hay Cloudflare; cả lần `auth.login` thất bại 21:32 cũng mang IP thật, nên giới hạn đăng nhập theo IP tính đúng người. Qua SSH tunnel (20:45) IP là `::ffff:172.23.0.1` (cổng mạng Docker), đúng dự kiến vì đường đó không qua proxy. Phương pháp: đọc `IpAddress` đã ghi sẵn trong nhật ký thao tác, không đăng nhập sai vào production.
    - Dữ liệu thử còn lại: tên `zz_rt_27379` bị mất dấu tiếng Việt ngay trong dữ liệu (`Th? refresh 27379 (kh?a)`), tài khoản đã khóa, dọn khi mở công khai.

19. **Đo RAM container sau khi dùng thật (04/11/2026, khoảng 21:50).** `docker stats --no-stream`: 139,9 MiB trên giới hạn 1 GiB (13,66%), CPU 4,71%, 11 tiến trình (PIDS). So với lúc nhàn rỗi (145,4 MiB, mục 13) thì không tăng. Kết luận: **giữ `mem_limit` 1024m** cho tới đợt nghiệm thu. Lý do: giới hạn chỉ là trần, không giữ chỗ RAM (container chỉ chiếm phần đang dùng, khoảng 140 MiB, nên không ảnh hưởng các dịch vụ khác trên LXC 101); mẫu đo mới là thao tác nhẹ, chưa có lượt nạp 5 file Excel (đoạn tốn RAM nhất). Sau khi nghiệm thu đo thêm đỉnh RAM lúc nạp rồi cân nhắc hạ xuống 512m.

20. **Nạp thử 2 ngày chốt bằng mock data qua giao diện production (04/11/2026, khoảng 22:00).**
    - Cách làm: `demo_planner` (phiên đã đăng nhập sẵn của chủ dự án, không gõ mật khẩu), màn Nạp dữ liệu, tab Bộ ngày chốt; mỗi bộ 5 file lấy từ `docs/MOCK_DT/Mock_Export_Data/` (đã gitignore, không vào repo); luôn Xem trước rồi mới Ghi.
    - Thư mục `271026` → ngày chốt **26/10/2026** (cut-off D = 27/10, ngày chốt = D−1): Xem trước 71 + 72 + 42 + 5 + 57 dòng hợp lệ, 0 lỗi, 0 cảnh báo; ghi thành công, lần nạp #5510–#5514, "dòng cũ bị thay" bằng 0 (chưa có dữ liệu trước).
    - Thư mục `281026` → ngày chốt **27/10/2026**: On Hand đọc 74, hợp lệ 71, **bỏ qua 3 dòng TRANSIT** (đúng thiết kế); Movement 72, PO Pending 34, PO receipt 10, TO 58; ghi thành công, lần nạp #5515–#5519; TO ghi 1 dòng mới và cập nhật 57 dòng cũ (khóa theo số TO); kiểm chéo 0 cảnh báo.
    - Kiểm lại màn Vị thế: ô Ngày chốt có "Mới nhất (27/10/2026)" và banner "Dữ liệu cũ… cách hôm nay 8 ngày (ngưỡng 2 ngày)" hiện đúng (BR-48). Hai lượt nạp chạy trên container production trong vài giây, không lỗi.
    - RAM sau nạp: console Proxmox LXC 101 (chủ dự án mở sẵn `docker stats`, chỉ đọc) báo **136,4 MiB / 1 GiB (13,32%)**, CPU 0,02%, 11 tiến trình, ngay sau hai lượt nạp. Số này là điểm đo sau khi nạp xong, **không phải đỉnh trong lúc nạp** (lượt nạp chỉ vài giây, `docker stats` cập nhật mỗi 1–2 giây nên chưa chắc bắt được). Kết luận tạm: mức dùng ổn định quanh 140 MiB, chưa thấy dấu hiệu rò bộ nhớ; chưa đủ cơ sở hạ `mem_limit`.

21. **Deploy 3–6 và quyết định tài khoản (05 → 06/11/2026).**
    - Deploy 3: run 41954410696, commit `6fef740` (PR #69, #70), 1m04s xanh, `checkout@v5` chạy tốt, `:prev` gắn; health UP, compat 150, `/favicon.ico` 48x48 đúng.
    - Deploy 4: run 41984060473, commit `63837b3` (PR #71 Vị thế, #74 Kế hoạch giao). Deploy 5: run 42013363386, commit `bbf6a5c` (PR #72 Đề nghị mua, #73 Khóa hàng). Mỗi lần khoảng 1 phút, xanh. Deploy 6: bản `83e637c` (PR #75, `/api/docs` bắt Basic Auth).
    - Tài khoản: `demo_planner/factory/viewer` đang HOẠT ĐỘNG với mật khẩu test, giữ để nghiệm thu (đính chính mục 18, ngày 04/11 đã khóa). `FULL` (vai trò FULL) do chủ dự án tạo để test mọi chức năng, vì `admin` không có quyền ghi và `demo_planner` thiếu quyền. Mật khẩu test chung yếu: đổi hoặc khóa trước khi mở cho người ngoài. `admin` đã đổi mật khẩu.
    - Dữ liệu thử: đề nghị mua thử `PR261105-001/002/003` đã CANCELLED; mock ngày chốt 26 và 27/10 còn trong DB production dùng chung (dev và prod chung một DB, không có staging; muốn DB test riêng thì mở Q mới).
    - `/api/docs`: dùng tài khoản app, cần quyền `api-docs.view` (ADMIN và FULL); test localhost: không mật khẩu 401, `demo_*` 403, FULL 200, tài khoản khóa 401 chung. Không gõ mật khẩu vào site production.


22. **Tăng `mem_limit` lên 1536m (14/11/2026, chủ dự án duyệt).**
    - Đề xuất của chủ dự án: tăng RAM vì đọc file Excel lớn từ D365 có thể làm RAM tăng vọt, vượt 1 GiB thì OOM giết container giữa lúc nạp.
    - LXC 101 (Proxmox Summary, chỉ xem, 14/11 khoảng 22:30): RAM 3,00 GiB, đang dùng 1,20 GiB (40%); swap 189/512 MiB (37%); 2 CPU.
    - Đo tại máy (Node, `xlsx` 0.20.3, đúng tùy chọn của `read-workbook.ts`, file giả lập kiểu D365, `process.resourceUsage().maxRSS`): 1 file 5,1 MB (0,4 triệu ô) → 275 MiB; 1 file 15,5 MB (1,2 triệu ô) → 550 MiB; bộ 5 file tổng 36 MB (2,8 triệu ô) → 689 MiB; 1 file 39 MB (3,0 triệu ô, vượt trần tải lên 20 MB) → 1.277 MiB. RAM tăng theo số ô, khoảng 25–30 MiB mỗi MB file nén.
    - Kết luận: file thật đã nạp tới nay nhỏ (đỉnh sau nạp khoảng 140 MiB), nhưng một file cỡ trần 20 MB ước khoảng 800 MiB kể cả nền NestJS, sát 1 GiB. Đặt **1536m**: bản cũ cũng 1,5 GiB nên tổng trần bằng 3 GiB của LXC; 2G sẽ làm tổng trần vượt RAM thật. Node tự đặt trần heap theo giới hạn cgroup nên không cần `NODE_OPTIONS`.
    - Còn lại: đo đỉnh khi nạp bộ file thật lớn nhất lúc nghiệm thu; nếu file D365 thật có thể vượt khoảng 10 MB thì cân nhắc trần tổng cho bộ 5 file ở server.
23. **Bật lưu ảnh Chụp lịch lên máy chủ (02/12/2026, chủ dự án yêu cầu).**
    - Tạo `/opt/DataImport_premixtrack_v3/snapshots` (chủ `1001:1001` như `imports`), nằm trong thư mục đã mount vào `/app/storage_data`, nên không sửa `docker-compose`.
    - Sao lưu `.env` thành `.env.bak-0212` (quyền 600), thêm `SNAPSHOT_EXPORT_DIR=/app/storage_data/snapshots`, so phần đầu với bản sao lưu; secret `ENV_FILE_V3` không ghi đè `.env` khi deploy.
    - `docker compose -p premixtrack-v3 up -d`; container healthy, ghi thử được. Xuất thử trả 201, ảnh ở `snapshots/02-12-2026/lich-giao-tat-ca-20261130.png` (756 KB).
    - Lưu ý: quyền lưu là `delivery-plan.view` (Q-078) nên tài khoản chỉ xem cũng ghi được file; theo dõi dung lượng thư mục.

## 3. Việc còn lại `[CHỜ]`

- `mem_limit` đổi 1024m → **1536m** (mục 22, chủ dự án duyệt 14/11/2026); không đặt 2G vì tổng trần hai ứng dụng sẽ vượt 3 GiB của LXC 101.
- Trước khi mở cho người ngoài: khóa hoặc đổi mật khẩu `demo_planner/factory/viewer` và `FULL`; dọn `zz_rt_27379`, `zz_i18n_qa1` (giữ khóa), `PR261102-001`, `PR261105-001/002/003` (CANCELLED), mock ngày chốt 26 và 27/10 (#5510–#5519); thu hồi token GitHub (chủ dự án tự làm).
- Đo đỉnh RAM lúc nạp 5 file khi nghiệm thu 21–27/11.
- Đã xong, bỏ khỏi danh sách: mục 16, 17, 18, 21.
