# TASK-QUY-TRINH-6-BUOC — Làm đúng quy trình 6 bước trước khi code tiếp

Ngày lập: 25/10/2026 · Trạng thái: **chờ chủ dự án duyệt** · Chỉ tài liệu, không code, không ghi SQL Server.
Nguồn: PDF `docs/references/6 bước triển khai dự án phần mềm.pdf`; đặc tả Phụ lục E.1 (GV-15), E.4; `docs/references/Hướng dẫn Dự Án Web-APP.md` mục 5.4, 7.1, 10; `docs/chuyen-giao/USER-STORIES.md` 1.1; đặc tả 1.3.

## 1. Mục tiêu

Sau task này, mỗi module sắp code đều có đủ **gói tài liệu theo 6 bước** (GV-15) và có cách kiểm tra rõ ràng; bộ tài liệu chung đạt checklist nghiệm thu của PDF. Khi đó mới code tiếp (bước 5a, F03b, F04 → F08…).

Định nghĩa đạt (cả task):
1. Checklist nghiệm thu của PDF (5 mục) đạt, mỗi mục có đường dẫn bằng chứng.
2. Có `SRS.md` theo phương án chủ dự án chọn (D1, mục 6).
3. Mỗi module chưa code có **Gói module** đủ (mục 4, WP5 và WP7): story, AC, flow, I-P-O, danh sách SP, quyền, phụ thuộc.
4. Bảng truy vết story → AC → flow → module → SP → test → trạng thái, kể cả các module đã code.
5. Skill `implement-feature`, `verify-change` có bước kiểm "sẵn sàng code" và "đối chiếu AC".
6. `docs/tien-do.md` cập nhật; mọi PR đã merge khi CI xanh.

## 2. Hiện trạng theo từng bước của PDF

| Bước | Đã có | Còn thiếu | Mức |
|---|---|---|---|
| 1. Ý tưởng, khả thi | Đặc tả mục 1 (4 thành tố), 1.1 (khả thi 3 góc, kết quả có số đo) | 2 chỉ số chưa có số (Q-019): thời gian nạp tối đa, người dùng đồng thời | Gần đủ |
| 2. Actor | Đặc tả 3.1 (4 Primary, 3 Secondary); `USER-STORIES.md` mục I | Hành vi của 3 Secondary chưa gắn story; chưa đối chiếu ma trận quyền sau khi sửa | Gần đủ |
| 3. User Story, AC | `USER-STORIES.md` 1.1: 26 story, 100% có AC | Chưa rà từng AC với BR và test; story cho phần chưa chốt (C: mặc định BR-49 → BR-51; D: kéo thả lịch, xuất Excel gửi NCC); AC chưa nằm trong tên test | Cần làm |
| 4. User Flow | 5 sơ đồ Mermaid (đặc tả 6.2, 6.3, 6.7, 6.8, 6.9) + 3 bảng trạng thái (6.4 → 6.6) | Chưa có flow cho nạp Master/Forecast, đề nghị mua, vị thế → chi tiết → sửa nhu cầu, tài khoản và phân quyền, dữ liệu cũ/nạp bù; chưa có quy tắc "story chính trỏ tới flow" | Cần làm |
| 5. Module, I-P-O | Đặc tả mục 5 (F01 → F08) có I-P-O theo bản FE; Phụ lục E.2 liệt kê SP | Chưa chuẩn hóa theo mẫu PDF (Input, Processing, Output kèm mã HTTP); chưa có module mới (nhật ký, cấu hình, TO, dữ liệu cũ, danh sách cần mua); chưa có bảng phụ thuộc giữa module (Low Coupling) | Cần làm |
| 6. Vibe Coding | `AGENTS.md`, `CLAUDE.md`, `.agent/rules.md`, 3 skill (System Prompt, khóa stack); code theo thứ tự SP → API → giao diện; kiểm bằng test | Chưa có `SRS.md` (GV-15); chưa có mẫu prompt theo module; chưa có điều kiện "sẵn sàng code"; mã AC chưa dùng làm tên test | Cần làm |
| Nghiệm thu | Chưa có | File checklist nghiệm thu kèm bằng chứng | Cần làm |

## 3. Phản biện về phạm vi và thời gian

- **Quỹ thời gian:** còn 15 ngày đến đóng băng code (09/11/2026). Còn 12 bước code (5a, 5, 6 → 14, 15). Nếu tài liệu ngốn quá 3 ngày thì mất khoảng một phần tư thời gian code. Đề xuất **time-box 3 ngày (26 → 28/10)**, code lại từ 29/10.
- **Không chép lặp:** `docs/domain/business-rules.md` là nơi duy nhất ghi `BR-xx` (`.agent/rules.md`). `SRS.md` và các gói module chỉ dẫn mã, không chép nội dung quy tắc.
- **Làm sâu theo nhu cầu code:** flow và I-P-O viết kỹ cho module **sắp code**; module đã code chỉ rà và đối chiếu.
- **Phần chưa chốt không lọt thành yêu cầu:** C (mặc định 60, 20, 30%), E (mã nhà máy khi có Master thật), D, G ghi `PROPOSED` hoặc `NEEDS_CONFIRMATION` cho tới khi chủ dự án chốt.
- **Nếu trễ, cắt từ cuối bảng:** WP8 (báo cáo truy vết tự động) → WP4 (flow của module cắt sau: F08b) → giữ bắt buộc WP0 → WP3, WP5, WP6, WP7.

## 4. Các gói công việc (mỗi gói một nhánh `chore/…`, một PR, có thể gộp gói nhỏ nếu cùng nhánh)

| Gói | Việc | Đầu ra | Đạt khi | Phụ thuộc | Time-box |
|---|---|---|---|---|---|
| **WP0** Chốt đầu vào còn mở | Hỏi chủ dự án (mục 6): Q-017, Q-018, Q-019, C, D1 → D4; ghi vào `open-questions.md` | Quyết định ghi lại | Mọi câu có trạng thái CONFIRMED hoặc hoãn có lý do | — | 2 giờ |
| **WP1** Bước 1 | Hoàn thiện mục 1.1 của đặc tả với số liệu Q-019 | Đặc tả mục 1, 1.1 | 4 thành tố, 3 góc khả thi, mọi chỉ số có số hoặc có lý do thiếu | WP0 | 1 giờ |
| **WP2** Bước 2 | Gắn hành vi của 3 Secondary vào story (nạp file, gửi Forecast, tạo PO); đối chiếu ma trận quyền với bảng actor | `USER-STORIES.md` mục I, bảng quyền | Mỗi actor có hành vi, mỗi hành vi có quyền hoặc có lý do không cần | WP0 | 1 giờ |
| **WP3** Bước 3 | Rà từng AC: AC → BR → test (hoặc "chưa có test"); bổ sung story cho phần đã chốt; giữ 3 đến 5 story mỗi actor; đánh dấu `ĐÃ CÓ`, `CHƯA LÀM` | `USER-STORIES.md` 1.2, bảng AC → BR → test | 100% AC có BR hoặc nguồn đặc tả; AC của module đã code trỏ tới test thật | WP0, WP2 | 4 giờ |
| **WP4** Bước 4 | Viết thêm User Flow cho luồng chính còn thiếu: F-06 nạp Master, Forecast; F-07 đề nghị mua (SENT → MATCHED, hủy); F-08 vị thế → chi tiết → sửa nhu cầu; F-09 tài khoản, vai trò; F-10 dữ liệu cũ, nạp bù. Mermaid chạy được; mỗi flow có điểm rẽ nhánh và vòng lặp lỗi | Đặc tả mục 6 (6.10 →) hoặc `docs/flows/` theo D2 | Mỗi story chính trỏ tới ít nhất một flow; mỗi flow có Start/End, Decision, vòng lặp lỗi | WP3 | 4 giờ |
| **WP5** Bước 5 | Danh mục module: chức năng, I-P-O (mẫu PDF, kèm mã HTTP), actor dùng, quyền, SP dự kiến, story và AC, flow; bảng phụ thuộc giữa module | `docs/modules/` hoặc đặc tả mục 5 theo D2 | Mỗi chức năng có I-P-O; không vòng phụ thuộc giữa module; module mới (audit, config, transfer, data-freshness, F08b) có đủ | WP3, WP4 | 6 giờ |
| **WP6** Bước 6 (a) | Làm `SRS.md` theo D1; rà System Prompt (persona, khóa stack, thứ tự SP → API → giao diện); soạn mẫu prompt 3 lệnh theo module (SP, API, giao diện) tham chiếu mã story, AC | `SRS.md`, `docs/modules/PROMPT-MAU.md` | `SRS.md` đủ bước 1 đến 5 (hoặc chỉ mục tới nguồn), không lệch nguồn | WP5 | 4 giờ |
| **WP7** Bước 6 (b) | Định nghĩa **Gói module** và điều kiện "sẵn sàng code" (Definition of Ready); sửa skill `implement-feature` (kiểm sẵn sàng, đối chiếu AC) và `verify-change` (AC → test, báo AC PASS hoặc NOT_RUN); quy ước tên test chứa mã AC | Skill đã sửa, mục trong `AGENTS.md` | Skill nêu rõ bước kiểm; một module mẫu (BR-48) chạy thử đúng quy trình | WP6 | 3 giờ |
| **WP8** Nghiệm thu | Checklist nghiệm thu (5 mục PDF + E.4 + Hướng dẫn 5.4) kèm bằng chứng; bảng truy vết đầy đủ (story → AC → flow → module → SP → test → trạng thái) | `docs/nghiem-thu-6-buoc.md` | Mọi dòng PASS hoặc NOT_RUN có lý do; chủ dự án duyệt | WP1 → WP7 | 3 giờ |

Tổng ước tính 28 giờ làm việc, dàn trên 3 ngày; chủ dự án cần dành thời gian duyệt ở WP0, WP3, WP5, WP8.

**Gói module** (tạo ở WP5, dùng từ WP7): với mỗi module, một mục gồm: (1) story và AC; (2) flow; (3) I-P-O từng chức năng; (4) danh sách SP và migration nếu có; (5) quyền và phạm vi nhà máy; (6) danh sách phân trang, sắp xếp, lọc, tìm (GV-08); (7) hành động ghi audit (GV-09); (8) endpoint Swagger (GV-12); (9) test phải có (domain, API, CSDL); (10) phụ thuộc module khác.

**Sẵn sàng code (Definition of Ready):** gói module đủ 10 mục; không còn câu hỏi `NEEDS_CONFIRMATION` chặn module; quyền đã có trong ma trận; chủ dự án duyệt gói.

## 5. Thứ tự và lịch đề xuất

| Ngày | Gói | Chủ dự án cần làm |
|---|---|---|
| 26/10 | WP0, WP1, WP2, WP3 | Trả lời câu hỏi WP0; duyệt rà AC |
| 27/10 | WP4, WP5 | Duyệt flow, module |
| 28/10 | WP6, WP7, WP8 | Duyệt SRS, checklist nghiệm thu |
| Từ 29/10 | Code: bước 5a, rồi F03b, F04, F05… mỗi module một gói, một PR | Duyệt gói trước khi code |

## 6. Quyết định cần chủ dự án chốt (WP0)

| # | Câu hỏi | Phương án | Đề xuất |
|---|---|---|---|
| D1 | `SRS.md` làm thế nào | **A** chỉ mục + tóm tắt bước 1 → 5, trỏ tới nguồn (không lặp BR); **B** gộp đầy đủ nội dung vào một file (đúng chữ PDF, nhưng lặp và dễ lệch) | A, kèm danh sách kiểm tay mỗi lần sửa nguồn |
| D2 | Chỗ đặt flow và gói module | **A** trong đặc tả mục 6 và mục 5 (một file, đã dài 140 KB); **B** thư mục riêng `docs/flows/`, `docs/modules/`, đặc tả chỉ dẫn | B (dễ đọc, dễ cho AI từng module) |
| D3 | Time-box | 3 ngày (26 → 28/10) như bảng, hay ít hơn | 3 ngày |
| D4 | Quy ước tên test chứa mã AC (đổi tên test đã có của module đã code) | Làm ở WP7 cho module đã code, hay chỉ áp cho module mới | Chỉ áp cho module mới, module cũ chỉ ghi vào bảng truy vết |
| Q-017 | "Tỷ lệ hàng bị khóa" có vào Bảng điều khiển không | Có (kg khóa ÷ SOH), không | Không |
| Q-018 | Duyệt ma trận quyền chi tiết (ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6) | Duyệt, hoặc sửa | Duyệt |
| Q-019 | Số liệu: thời gian nạp tối đa một bộ 5 file, số người dùng đồng thời | Chủ dự án cho số | — |
| C | Giá trị mặc định BR-49 → BR-51 (60 ngày, 20 ngày, 30%) | Chốt hoặc đổi | Chốt |
| D | Kéo thả lịch, xuất Excel gửi NCC | Đưa vào đặc tả (story, AC, I-P-O) hoặc để sau | Để sau 09/11 |

## 7. Cách làm giữa các phiên

- Mỗi gói: nhánh `chore/<mô tả>` từ `dev` mới nhất, một PR, mô tả PR theo mẫu `verify-change` (gói tài liệu: không áp dụng G1 → G10, ghi "không áp dụng"). Merge khi CI xanh theo `.agent/rules.md`.
- Đầu phiên đọc `docs/tien-do.md` và plan này; cuối phiên cập nhật `docs/tien-do.md`.
- Không sửa `.skill/` (khung giảng viên) và `PremixTrack-FE`; không chạy lệnh ghi lên SQL Server; không đụng 3 file chưa commit ở thư mục chính (`.gitignore`, `.skill/skill.md`, `docs/operations/local-development.md`).
- Phát hiện mâu thuẫn giữa story, đặc tả, BR, code: ghi `Q-xxx` vào `docs/open-questions.md` và hỏi chủ dự án, không chọn ngầm.

## 8. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Tài liệu ngốn thời gian code | Time-box, cắt theo mục 3 |
| Lặp nội dung giữa `SRS.md`, đặc tả, BR dẫn tới lệch | Phương án D1-A, `SRS.md` chỉ dẫn mã |
| Đổi quy tắc giữa chừng làm vỡ gói module | Chỉ đổi qua `open-questions.md` và PR riêng; gói module ghi phiên bản |
| Test tên AC cho module cũ tốn công | D4: chỉ áp cho module mới |

## Phụ lục. Prompt cho phiên chat mới

Nằm ở `docs/plans/PROMPT-QUY-TRINH-6-BUOC.md`.
