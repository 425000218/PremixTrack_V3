# Tiến độ PremixTrack bản 3

Cập nhật: 10/11/2026 (lịch sử mục 3z8: PR #76 → #109, file chốt dự báo, khung giao diện, thanh bên và thanh trên cố định, chặn leo thang đặc quyền BR-59, deploy tới `c0f101e`) · Nhánh chính `dev` · Mỗi task một nhánh con + PR (GitHub `425000218/PremixTrack_V3`) · Hạn: đóng băng code 20/11/2026 (dời từ 09/11, chủ dự án 05/11), nộp 25/11/2026 (chủ dự án xác nhận 06/11).

Chi tiết từng task, kết quả kiểm tra, quyết định: `docs/lich-su/tien-do-lich-su.md` (không nạp tự động; chỉ phiên điều phối sửa file này và file lịch sử, xem `AGENTS.md`).

## 1. Đang ở đâu

- Chức năng F01 → F08 (bước 0 → 15), tra cứu Điều chuyển (TO), BR-48, ma trận quyền mới, refresh token, song ngữ VI/EN, nhận diện LHU, khung giao diện mới, file chốt dự báo (BR-55 → BR-57) đã ở `dev`.
- `dev` đang ở `d085042` (PR #110 là merge cuối). Production LXC 101 chạy `dev` `c0f101e` (`:prev` = `ccd5028`).
- `npm run test:db` 263 PASS, 1 skipped, 0 FAIL (10/11/2026, `dev` `c0f101e`, DB NUC, sau migration 008). Migration 008 đã chạy trên `PremixTrack_V3` (ADMIN 21 → 31 dòng quyền, lịch sử mục 3z8).
- Q-052 làm xong ở #109 (BR-59: quyền cấp hoặc gán phải nằm trong quyền của người thao tác); chưa kiểm BR-59 trên bản chạy thật (cần tài khoản có `role.manage` không phải ADMIN).
- Lịch: đóng băng code 20/11, nghiệm thu + debug 21–23/11, đệm 24/11, nộp 25/11. Báo cáo, slide, deploy chạy song song.
- Ghi chú đọc bảng: "Mục lịch sử" là mục `##` trong `docs/lich-su/tien-do-lich-su.md`. Mọi bước dưới đây đã nằm ở `dev` (đối chiếu `git log --merges`), trừ dòng ghi khác.

| Bước | Nội dung | Trạng thái | PR | Mục lịch sử |
|---|---|---|---|---|
| 0 | Khung NestJS + client, baseline CSDL, seed, test DB, chép domain | `READY_FOR_REVIEW` (`test:db` PASS 17/10) | trước PR | 3 |
| 1 | F01a: đăng nhập, Guard, rate limit, audit, CLI tạo ADMIN | `READY_FOR_REVIEW` (`test:db` PASS 17/10) | trước PR | 3b |
| 2 | F01b: quản lý tài khoản, nhật ký, `GET /roles`, `/factories` | `READY_FOR_REVIEW` (`test:db` PASS 17/10; ở `dev`) | #1 | 3c |
| 3 | F02a: danh mục chỉ xem (NL, NCC, nhà máy–NL); 4 SP | `READY_FOR_REVIEW` (`test:db` PASS 17/10; ở `dev`) | #3 | 3d |
| DB | Dựng DB `PremixTrack_V3`, `test:db` lần đầu | `DONE` (17/10) | #4 | 3e |
| 4 | F03a: nạp Master Data (xem trước, ghi, lưu file gốc) | `DONE` (`test:db` PASS 46/46, 18/10) | #5 | 3f |
| TO | Tra cứu Điều chuyển nội bộ; migration 001, 002 | `DONE` (`test:db` PASS 62/62, 25/10) | #8 | 3g |
| BR-48 | Dữ liệu cũ: `GET /data-freshness`, thanh cảnh báo | `READY_FOR_REVIEW` (`test:db` PASS 65/65, 25/10) | #12 | 3h |
| QT | Rà quy trình 6 bước, WP0 → WP8, USER-STORIES, SRS (chỉ tài liệu) | `DONE` (chủ dự án duyệt Q-022, 25/10) | #14 – #26 | 3i, 3j |
| 5a | Ma trận quyền mới, migration 003, `audit.view` | `DONE` (`test:db` PASS 65/65, 26/10) | #27 | 3k |
| 5 | F03b: bộ 5 file ngày chốt, Forecast, lịch sử nạp; 15 SP | `READY_FOR_REVIEW` (`test:db` PASS 77/77, 26/10) | #29, #30 | 3m |
| 6 | F04a: bảng vị thế, chi tiết cặp | `DONE` (`test:db` PASS 84/84, 26/10) | #33 | 3n |
| 7 | F05: Bảng điều khiển; không SP mới | `READY_FOR_REVIEW` (giao diện 4 vai trò PASS, 26/10) | #34 | 3o |
| 8 | F06: tồn bị khóa; 3 SP | `READY_FOR_REVIEW` (`test:db` PASS 101/101) | #35 | 3p |
| 9 | F02b: cấu hình chung, ngưỡng cặp, thuộc tính, theo dõi cặp; 8 SP | `READY_FOR_REVIEW` khi mở PR (SP chạy sau) | #36 | 3q |
| 11 | F08: Đề nghị mua; 4 SP + 1 TVP | `READY_FOR_REVIEW` (`test:db` PASS 147/147, 27/10) | #37 | 3r |
| 12 | F04b: nhu cầu tháng sửa tay, cờ PO trễ, cờ BR-49 → BR-51 | `READY_FOR_REVIEW` (`test:db` PASS 163/163, 27/10) | #38 | 3s |
| 10 | F07: kế hoạch giao tuần | `DONE` | #39 | 3t |
| 13 | F04c: dự phóng 28 ngày, đề xuất lịch giao; không SP mới | `DONE` (CI xanh; còn `NOT_RUN` ghi ở mục lịch sử) | #40 | 3u |
| 14 | F01c + M09: phân quyền động, xem nhật ký | `READY_FOR_REVIEW` (`test:db` PASS 216/216, 27/10) | #41 | 3v |
| 15 | F08b: danh sách cần mua (bảng, 3 SP, API, tab) | `READY_FOR_REVIEW` (`test:db` PASS 235/235; Q-027, Q-028) | #42, #43 | 3w |
| CV | Chốt việc chờ, đóng `NOT_RUN` giao diện, rà soát chéo (28/10) | `DONE` | #44, #45, #46 | 3x, 3z, 3y |
| Health | Health qua stored procedure | `DONE` (Q-002 chốt) | #48 | 3z2 |
| GV | Chốt câu hỏi giảng viên (phương án nhóm 28/10) | Chờ giảng viên xác nhận | #47 | 3z (mục 28/10) |
| Auth | Refresh token HttpOnly (Q-012 Hybrid); migration 006 | `DONE` (`test:db` PASS 253/253, 01/11) | #49 | 3z3 |
| i18n | Giao diện song ngữ VI/EN (US-ALL-04, US-ALL-05) | `DONE` | #50 – #52 | 3z4 |
| LHU | Nhận diện thương hiệu LHU, giao diện phẳng, sidebar | `DONE` | #57 – #64 | 3z5 |
| Deploy | Triển khai LXC 101: nhật ký, tiến độ | `DONE` (chạy `c0f101e`) | #65, #69 | 3z6 |
| UI1 | Đợt UI/UX 04 → 05/11: Vị thế, Kế hoạch giao, Đề nghị mua | `DONE` | #68, #71 – #75 | 3z7 |
| UI2 | Đợt 06 → 08/11: khung mới, cột Vị thế, "PO chưa giao", file chốt dự báo, BR-58 | `DONE` | #76 – #95 | 3z8 |
| UI3 | Dọn nợ kỹ thuật, khung Đề nghị mua / Kế hoạch giao, chọn cả file, z-index, thanh cố định, BR-59 | `DONE` | #97 – #109 | 3z8 |
| TD | Cập nhật tiến độ 10/11 (`c0f101e`, test:db xanh, migration 008) | `DONE` | #108, #110 | 3z8 |

## 3l. Việc nhỏ chờ gộp vào PR task kế tiếp

Quy tắc ở `.agent/rules.md` mục Git (gộp việc nhỏ, 26/10/2026). Làm xong thì xóa dòng khỏi danh sách.

- 10/11/2026: kiểm tay tài khoản viewer trên production `c0f101e` (Claude in Chrome, chỉ đọc): menu 7 mục, 5 màn quản trị báo "Không có quyền", không có nút ghi, 11 màn không tràn ngang; chưa kiểm trường hợp BR-59 chặn trên bản chạy thật (cần tài khoản có `role.manage` không phải ADMIN).
- 08/11/2026: danh sách "Việc còn lại sau đợt này" ở mục 3z8 (đặc biệt: chạy lại `npm run test:db`, PR xóa hai cột dự báo cũ của `usp_Position_LoadSnapshot`, migration 008).
- 06/11/2026: nợ UI và nợ kỹ thuật ở cuối mục 3z7 (chưa giao ai), trừ các mục đã xử lý ở 3z8; ~~câu giấy phép Roboto trong đặc tả chờ duyệt~~ (đã sửa sang SIL OFL 1.1 ở đặc tả 1.3.4, chủ dự án duyệt 08/11/2026).
- 06/11/2026: ghi chú ở tài liệu mock rằng cột "Ngày tạo", "Tuổi" của PO có thể lệch với file mock (Q-063).
- 06/11/2026: tên `zz_rt_27379` mất dấu trong dữ liệu (dọn khi mở công khai).

## 4. Việc chờ chủ dự án

Chỉ giữ mục chưa xong (các mục đã gạch nằm trong file lịch sử, mục 4 cũ). Mục bỏ vì đã có bằng chứng xong (PR đã merge, `test:db` 263 PASS 10/11) liệt kê trong mô tả PR của task tách tiến độ.

1. Trả lời trong `docs/open-questions.md`: Q-003 (chống ghi đè lưới F07; bước 10 đã xong, đối chiếu xem đã chốt chưa).
2. Câu hỏi gửi giảng viên vẫn đang treo (chủ dự án đã chốt phương án nhóm 28/10/2026, **chờ giảng viên xác nhận**): Q-N02, Q-N03, Q-N04, R1, R2, Q-023, Q-005. ~~Q-N05~~ đã chốt: chủ dự án chọn Hybrid 01/11/2026 (Q-012) và báo giảng viên đã chốt đúng phương án này (chưa có văn bản, nếu có thì dán vào `open-questions.md`).
3. Trả lời Q-058 (deploy LXC 101: thư mục import/export, tên thư mục hoa/thường, HĐH và Node, reverse proxy/HTTPS, vị trí DB và chuỗi kết nối, systemd/pm2, cách cập nhật).
4. Quy trình PR (lịch sử mục 2b PR-4): đặt ruleset cho `dev` (Settings → Rules → Rulesets) nếu chưa đặt; `rules.md` chỉ yêu cầu CI xanh.
5. Bước 4: sao lưu DB rồi nạp file Master mẫu thật để kiểm AC-03.01.
6. Bước 14: trả lời Q-026 (không chặn).
7. Bước 15: đồng ý (hoặc không) sửa đặc tả 5.9 dòng "Quyền" theo Q-028.
8. Triển khai LXC 101/102 (lịch sử mục 3z6 và `docs/operations/nhat-ky-trien-khai-lxc101.md`): đóng băng code 20/11, nghiệm thu + debug 21–23/11, đệm 24/11, nộp 25/11; báo cáo, slide, deploy song song từ nay.
9. Giao diện LHU: còn `ui-de-nghi-mua` (chờ xác nhận); kiểm BR-59 trên bản chạy thật (xem 3l).
10. Nhập lead time NCC nhập khẩu nếu cần (4 NCC IMPORT đang để trống; lịch sử mục 3z8).
