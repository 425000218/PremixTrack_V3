# Tiến độ PremixTrack bản 3

Cập nhật: 17/11/2026 (lịch sử mục 3z8, L1 → L18: PR #76 → #151, file chốt dự báo, khung giao diện, thanh bên và thanh trên cố định, chặn leo thang đặc quyền BR-59, deploy tới `814ad9d`) · Nhánh chính `dev` · Mỗi task một nhánh con + PR (GitHub `425000218/PremixTrack_V3`) · Hạn: đóng băng code 20/11/2026 (dời từ 09/11, chủ dự án 05/11), nộp 25/11/2026 (chủ dự án xác nhận 06/11).

Chi tiết từng task, kết quả kiểm tra, quyết định: `docs/lich-su/tien-do-lich-su.md` (không nạp tự động; chỉ phiên điều phối sửa file này và file lịch sử, xem `AGENTS.md`).

## 1. Đang ở đâu

- Chức năng F01 → F08 (bước 0 → 15), tra cứu Điều chuyển (TO), BR-48, ma trận quyền mới, refresh token, song ngữ VI/EN, nhận diện LHU, khung giao diện mới, file chốt dự báo (BR-55 → BR-57) đã ở `dev`.
- `dev` đang ở `814ad9d` (PR #151, F09 Đề nghị điều chuyển); code mới nhất: #149, #150, #151; #110 → #112, #114 → #121, #124, #125, #127, #129, #131 → #134, #137 → #139, #141, #142, #146 → #148 chỉ tài liệu. Production LXC 101 chạy `dev` `814ad9d` (deploy 17/11/2026, run 44025158147; `:prev` chưa đối chiếu, lần deploy trước là `4a3dc92`; migration 009 đã chạy lên `PremixTrack_V3` 16/11; `mem_limit` 1536m; `.env` đã sửa `IMPORT_RAW_DIR`, file nạp ở `/opt/DataImport_premixtrack_v3/imports/`). SP `usp_Import_ListIssues` (thêm `FileChecksum`) đã chạy lên `PremixTrack_V3` 14/11; `test:db` 263 PASS, 1 skipped, 0 FAIL.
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
| Deploy | Triển khai LXC 101: nhật ký, tiến độ | `DONE` (chạy `814ad9d` từ 17/11) | #65, #69, #120, #125, #127, #129, #131, #132 | 3z6, L6, L8, L9, L10, L11, L14, L15, L16, L18 |
| UI1 | Đợt UI/UX 04 → 05/11: Vị thế, Kế hoạch giao, Đề nghị mua | `DONE` | #68, #71 – #75 | 3z7 |
| UI2 | Đợt 06 → 08/11: khung mới, cột Vị thế, "PO chưa giao", file chốt dự báo, BR-58 | `DONE` | #76 – #95 | 3z8 |
| UI3 | Dọn nợ kỹ thuật, khung Đề nghị mua / Kế hoạch giao, chọn cả file, z-index, thanh cố định, BR-59 | `DONE` | #97 – #109 | 3z8 |
| TD | Cập nhật tiến độ 10/11 (`c0f101e`, test:db xanh, migration 008) | `DONE` | #108, #110 | 3z8 |
| TD2 | Tách `tien-do.md` (186 KB → 9 KB), đổi quy trình ghi tiến độ, bỏ qua `.claude/worktrees/` | `DONE` | #111, #112 | L1 |
| UI4 | Cụm VI/EN + sáng/tối chuyển xuống chân thanh bên và ngăn kéo (AC-LAY-06.1) | `DONE` (`NOT_RUN` 375×667 đóng ở #115) | #113 | L2 |
| TD3 | Dọn worktree và nhánh local cũ; sửa quy tắc gộp việc nhỏ, thư mục chính sạch khi ở `dev`; `.gitignore` thêm 2 mục | `DONE` | #114 | L2 |
| UI5 | Đo ma trận 375×667 và 375×812 × VI/EN × Sáng/Tối (ALL-07.6, LAY-06.1: 8/8 đạt); kiểm tối/EN 4 màn mới (32 ô đạt); chỉ tài liệu | `DONE` (đo bằng Vite + API giả, không DB thật) | #115 | L3 |
| TD4 | Tiến độ 14/11 (chiều), đóng việc ghi chú Q-063 (đủ ở `open-questions.md`; `docs/MOCK_DT/` không commit), gộp dòng LAY-06.1 trùng | `DONE` | #116 | L3 |
| UI6 | Đo lại 5 nợ UI/kỹ thuật 06/11 (mục 3z7): `tsc` e2e, tên NL ở Kế hoạch giao, tab Gợi ý đã hết; tab Nguyên liệu cuộn trong khung (đúng AC-LAY-01.4); ô ngày mm/dd/yyyy ghi thành giới hạn của AC-ALL-04.5 (#119); không đổi mã | `DONE` | #117, #118 | L4 |
| XU | Xuất Excel vị thế (US-POS-03, `GET /position/export`, dựng ở server), Excel kế hoạch giao (US-DEL-01) và chụp lịch PNG gửi từng NCC + ZIP (US-DEL-02, chép TASK-050 bản FE, bỏ "Đã gửi"); quyền xem (Q-078); không SP mới | `DONE` (CI xanh; kiểm production 14/11 bằng admin và FACTORY BD: đạt; ZIP sửa ngày giờ ở #126; còn `NOT_RUN`: sao chép clipboard trên Chrome thật; `test:db` không cần vì không đổi SP) | #121, #122, #123, #126 | L7, L9 |
| RAM | `mem_limit` của `premixtrack-v3-app` 1024m → 1536m (đề xuất chủ dự án, đo đỉnh RAM khi đọc Excel tại máy; LXC 101 3 GiB, bản cũ 1,5 GiB nên không đặt 2G) | `DONE` (deploy run 43611214775: 146,3 MiB / 1,5 GiB; còn: đo đỉnh khi nạp file thật lớn nhất lúc nghiệm thu) | #128, #129 | nhật ký LXC 101 mục 22 |
| FG | US-SUP-12: lưu file nạp `<BatchType>/<BatchID>_<tên gốc>` như bản FE (lưu tạm `_tmp/<SHA-256>` trước SP, đổi tên sau khi có BatchID); "Tải file gốc", "Xem nội dung" ở Lịch sử nạp (`GET /imports/:batch/file`, `/content`, quyền `import.view`, theo TASK-046 bản FE); file cũ tên SHA-256 vẫn đọc được | `DONE` (`test:db` 263 PASS; kiểm production #5832: xem nội dung 200, tải về trùng SHA-256 file trên máy chủ) | #130, #131 | L10 |
| AC-CT | Chi tiết cặp và luồng lịch giao ↔ Vị thế, 13 AC (LOC-02.6 → .8, LOC-03.6, .7, POS-01.21, .22, SUP-06.10 → .14, VIE-01.5): nhu cầu tháng một khối, lịch sử gập, bảng PO gọn, khóa / mở khóa tại chi tiết, `open=` trên URL, ô Bảng điều khiển mở khung, nút lịch giao, Kế hoạch giao đọc URL, "Quay lại Vị thế"; sửa regex bộ lọc URL trang Vị thế; chỉ client, không SP | `DONE` (CI xanh, `npm test` 3320 PASS; đo bằng API giả; đã kiểm production 15 → 16/11 bằng tài khoản admin, gồm 375 px, tối, EN và lưu thật; còn chưa kiểm ẩn nút theo quyền, ghi ở 3l) | #133 → #136 | L12, L13, L14, L15 |
| UI7 | Tối ưu khung chi tiết cặp, 8 AC (POS-01.23 → .29, SUP-06.15): một thẻ lưới chồng đôi thay ba thẻ, bảng dự phóng 3 cột đóng mặc định và chỉ hiện ngày có sự kiện, bảng PO chồng ô, mục rỗng một dòng, thanh nhảy mục, khung trượt bỏ dòng tiêu đề nhóm, `add=1` dùng một lần; chỉ client, không SP | `DONE` (CI xanh, `npm test` 3355 PASS; production `ebc4f0e` 16/11: khung 1419 px ở 1536 × 730 px, trước 2672 px; không bảng nào cuộn ngang ở 375 / 768 / 1536 px) | #139, #140 | L15 |
| UI8 | Khung chi tiết cặp trên điện thoại, 5 AC (POS-01.30 → .34): nhãn ngắn một dòng, dòng PO thành khối hai dòng, chân khung một hàng, thanh nhảy mục ≤ 44 px, bảng dự phóng hiện kg số nguyên; cắt thêm sau số đo production (ghi chú dự phóng sau nút xem bảng, mốc một dòng, thẻ Nhu cầu gọn); chỉ client, không SP | `DONE` (CI xanh, `npm test` 3395 PASS; production `4a3dc92` 16/11 ở 375 × 812 px: cuộn 1652 px, trước 2080 px; vùng nhìn 686 px, trước 630 px; EN tối 1748 px, sát trần 1750 px) | #142, #144, #145 | L16 |
| UI9 | Bảng điều khiển, 4 AC (VIE-01.6 → .9): tab "Tổng quan" / "Ma trận" (`?tab=matrix`), thẻ "Lịch NCC giao" theo ngày (ngày trước / sau / Hôm nay, gom theo NCC, trạng thái chuyến bằng `tripStatus`), bấm chuyến mở Kế hoạch giao đúng tuần (`weekStart` trên URL); chỉ client, không API mới | `DONE` (CI xanh; production 16/11: 16/11 có 3 chuyến 0.74 tấn, 14/11 có 6 chuyến 38.675 tấn trạng thái Trễ; không tràn ngang ở 375 / 768 / 1536 px) | #142, #143 | L16 |
| TR | F09 Đề nghị điều chuyển giữa các nhà máy (chủ dự án bổ sung 16/11/2026): BR-60 → BR-66, US-SUP-13 (11 AC), UF-17, M14; bảng `fact_Transfer_Request`, `cfg_System.TransferLeadDays`, 4 mã quyền (35 mã), 6 SP mới + 3 SP sửa; module `transfer-request` (6 đường dẫn), BR-62 trừ đề nghị SENT vào gợi ý mua ở tab Gợi ý (Q-081: Danh sách cần mua không trừ); tab "Đề nghị điều chuyển" ở màn Điều chuyển, hai mục gập sau nút ở chi tiết cặp, ô cấu hình | `DONE` (migration 009 và 9 SP chạy lên `PremixTrack_V3` 16/11 sau sao lưu; `test:db` 304 PASS; `npm test` 3618 PASS; production `814ad9d` 17/11 kiểm bằng PLANNER: đề xuất, chặn vượt dư, tạo, trừ gợi ý mua, xuất Excel, hủy đều đạt; chưa kiểm: khớp TO thật, ô cấu hình, VIEWER, ghi ở 3l) | #148 → #151 | L18 |

## 3l. Việc nhỏ chờ gộp vào PR task kế tiếp

Quy tắc ở `.agent/rules.md` mục Git (gộp việc nhỏ, 26/10/2026; sửa 14/11/2026). Chỉ ghi việc **phải chờ** (cần chủ dự án quyết, cần phiên task, cần quyền ghi SQL); việc phiên điều phối tự làm được thì làm luôn trong PR tiến độ. Muốn gộp một mục vào PR của task nào thì viết mục đó vào prompt giao task. Làm xong thì xóa dòng khỏi danh sách.

- 17/11/2026: trên production `814ad9d` còn chưa kiểm: khớp đề nghị điều chuyển với TO thật (cần một lần nạp file TO có TO cùng nguyên liệu, cùng tuyến, sau ngày tạo đề nghị; BR-65, AC-SUP-13.7), ô "Số ngày vận chuyển điều chuyển" (cần tài khoản có `system-config.edit`, AC-SUP-13.11), VIEWER với màn hình mới, AC-VIE-01.9 với vai trò thiếu `delivery-plan.view`, nút "Mở khóa" với viewer (AC-LOC-02.7), tối / EN của phần mới, trình đọc màn hình thật, execution plan của 6 SP mới. Vai trò tự tạo `FULL` (31 quyền) chưa có 4 mã `transfer-request.*`. Chủ dự án nên đổi mật khẩu admin (đã gửi qua trò chuyện 15 → 16/11).
- 17/11/2026: cần chủ dự án quyết (chưa có AC): khung chi tiết bản EN ở 375 px đo 1764 px với PLANNER (trần 1750 px đo bằng bản VI, VI đạt 1700 px); ba điểm nhỏ của F09: cột trạng thái trong file Excel ghi mã `SENT` thay vì chữ, câu "cần nhập số TO" còn hiện sau khi chọn "Đã hủy", bấm dòng ở tab Đề nghị điều chuyển không mở chi tiết; Q-079 (nhà máy cho ở mức NO_DEMAND), Q-080 (file TO có cột ghi chú không) vẫn mở, không chặn.
- 16/11/2026: run deploy 43838026125 kẹt ở "queued" phía GitHub (không tạo job dù runner `lxc101-v3` online, rảnh; không hủy được). Không chặn deploy sau; lệnh chờ deploy của phiên điều phối nên có giới hạn thời gian.
- 10/11/2026: kiểm tay tài khoản viewer trên production `c0f101e` (Claude in Chrome, chỉ đọc): menu 7 mục, 5 màn quản trị báo "Không có quyền", không có nút ghi, 11 màn không tràn ngang; chưa kiểm trường hợp BR-59 chặn trên bản chạy thật (cần tài khoản có `role.manage` không phải ADMIN).
- 08/11/2026: phần còn mở của "Việc còn lại sau đợt này" (mục 3z8): 5 trang quản trị (Tài khoản, Phân quyền, Nhật ký, Danh mục, Nạp dữ liệu) chưa dùng thẻ lọc gọn riêng (chưa có AC, cần chủ dự án quyết có làm không); chưa kiểm thao tác ghi thật của 4 màn mới trên site thật (chờ test tay). Đã xong: `test:db`, xóa cột dự báo cũ (#98), migration 008, tối/EN 4 màn mới (#115).
- 06/11/2026: nợ kỹ thuật còn lại ở cuối mục 3z7: chưa kiểm execution plan cho `usp_Position_LoadSnapshot` và truy vấn UserID của `sys_Refresh_Token` (cần chủ dự án chạy SQL). Nợ UI ở 3z7 đã đo lại và đóng ở #117 (lịch sử L4).
- 14/11/2026: `npx tsc --noEmit -p tsconfig.json` ở `server/` còn lỗi cũ: `tests/unit/userAdminServices.test.ts:237` (`factoryIds` không thuộc `UpdateUserInput`) và lỗi cấu hình khi test import từ `client/` (TS2835/TS6059). `npm test`, build và CI không bị ảnh hưởng; cần phiên task.
- 06/11/2026: tên `zz_rt_27379` mất dấu trong dữ liệu (dọn khi mở công khai).

## 4. Việc chờ chủ dự án

Chỉ giữ mục chưa xong (các mục đã gạch nằm trong file lịch sử, mục 4 cũ). Đã bỏ ngày 10/11/2026 vì xong: Q-003 (`RESOLVED` 27/10), Q-026 và Q-028 (`CONFIRMED` 27/10, đặc tả 5.9 đã sửa 28/10), nạp file Master thật (DB có Master và 72 cặp, ngày chốt 30/10). Chi tiết: lịch sử mục L1.

1. Câu hỏi gửi giảng viên vẫn đang treo (chủ dự án đã chốt phương án nhóm 28/10/2026, **chờ giảng viên xác nhận**): Q-N02, Q-N03, Q-N04, R1, R2, Q-023, Q-005. ~~Q-N05~~ đã chốt: chủ dự án chọn Hybrid 01/11/2026 (Q-012) và báo giảng viên đã chốt đúng phương án này (chưa có văn bản, nếu có thì dán vào `open-questions.md`).
2. Trả lời Q-058 (deploy LXC 101: thư mục import/export, tên thư mục hoa/thường, HĐH và Node, reverse proxy/HTTPS, vị trí DB và chuỗi kết nối, systemd/pm2, cách cập nhật).
3. Quy trình PR (lịch sử mục 2b PR-4): đặt ruleset cho `dev` (Settings → Rules → Rulesets) nếu chưa đặt; `rules.md` chỉ yêu cầu CI xanh.
4. Triển khai LXC 101/102 (lịch sử mục 3z6 và `docs/operations/nhat-ky-trien-khai-lxc101.md`): đóng băng code 20/11, nghiệm thu + debug 21–23/11, đệm 24/11, nộp 25/11; báo cáo, slide, deploy song song từ nay.
5. Giao diện LHU: còn `ui-de-nghi-mua` (chờ xác nhận); kiểm BR-59 trên bản chạy thật (xem 3l).
6. Nhập lead time NCC nhập khẩu nếu cần (4 NCC IMPORT đang để trống; lịch sử mục 3z8).
