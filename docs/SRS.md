# SRS — PremixTrack V3 (chỉ mục và tóm tắt bước 1 → 5)

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP6, phương án D1-A: **chỉ mục và tóm tắt, trỏ tới nguồn, không chép `BR-xx`**). **Đã duyệt ngày 26/10/2026 (chủ dự án).**. File này là "SRS.md" theo GV-15 và PDF "6 bước" (khâu 2 của Vibe Coding: nối bước 1 → 5 thành một tài liệu đưa cho AI). Nội dung đầy đủ nằm ở nguồn; khi nguồn đổi, kiểm danh sách ở mục 8.

## 1. Bước 1 — Ý tưởng và khả thi
Nguồn: đặc tả `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md` mục 1, 1.1.

| Thành tố | Tóm tắt |
|---|---|
| Mô tả | Ứng dụng web theo dõi tồn kho và đặt hàng nguyên liệu premix cho thức ăn gia súc nhiều nhà máy; thay việc tổng hợp tay nhiều file Excel xuất từ ERP D365. |
| Mục tiêu chung | Phát hiện sớm thiếu hụt hoặc tồn dư. |
| Mục tiêu chi tiết | Nạp file ERP có kiểm lỗi; tính tồn khả dụng, DOI, ngày hết hàng, cảnh báo bốn mức; bảng điều khiển, kế hoạch giao, đề nghị mua, phân quyền theo vai trò và nhà máy. |
| Kết quả mong đợi (số đo) | 6 nhà máy, 26 NL, 72 cặp; công thức khớp đáp án tính tay (0,01 kg, 0,1 ngày); nạp bộ 5 file một transaction và **≤ 20 giây**; **10 người dùng đồng thời**; 100% API kiểm quyền ở server (Q-019). |
| Khả thi | Kỹ thuật: khả thi (đã chạy bước 0 → 4, TO, BR-48). Thời gian: khả thi nếu cắt đúng ưu tiên, đóng băng code 20/11/2026 (dời từ 09/11, chủ dự án 05/11), nộp khoảng 02/12/2026 (chờ xác nhận hạn nộp thật). Nguồn lực: một người cộng agent AI. |
| Ngoài phạm vi | Đặc tả mục 2.3: không JRP, không gom chuyến, không AI, không điều xe, không BOM. Kéo thả lịch và xuất Excel gửi NCC: để sau đóng băng 20/11 (Q-021 mục D). |

## 2. Bước 2 — Actor
Nguồn: `docs/chuyen-giao/USER-STORIES.md` mục I; ma trận quyền `docs/domain/roles-permissions.md`.

| Actor | Loại | Phạm vi nhà máy | Mã vai trò |
|---|---|---|---|
| Quản trị hệ thống | Primary | ALL | `ADMIN` (21 quyền, không làm nghiệp vụ điều phối) |
| Điều phối trưởng chuỗi cung ứng | Primary | ALL | `PLANNER` (18) |
| Điều phối viên nhà máy | Primary | ASSIGNED | `FACTORY` (10) |
| Cấp quản lý | Primary | ALL | `VIEWER` (6) |
| ERP D365 (file Excel), bộ phận lập Forecast, bộ phận mua hàng | Secondary | — | Không có tài khoản; đi vào hệ thống qua file do PLANNER nạp hoặc xuất |

## 3. Bước 3 — User Story và AC
Nguồn: `USER-STORIES.md` (31 story, 141 AC dạng `AC-<US>-<n>`; 01/11/2026 thêm ALL-04, ALL-05 = 15 AC, Q-059; 03/11/2026 thêm ALL-06, ALL-07 = 25 AC, Q-060); truy vết AC → BR → test: `docs/chuyen-giao/TRUY-VET-AC.md`.

| Nhóm | Story |
|---|---|
| ALL | ALL-01 → ALL-07 (ALL-04 đổi ngôn ngữ VI/EN, ALL-05 sáng/tối: đã code; ALL-06 thương hiệu LHU và giao diện phẳng, ALL-07 khung sidebar: `CHƯA LÀM`), POS-01, POS-02 |
| ADMIN | ADM-01 → ADM-05 |
| PLANNER | SUP-01 → SUP-10 (SUP-10 `PROPOSED`) |
| FACTORY | LOC-01 → LOC-04 |
| VIEWER | VIE-01 → VIE-03 |

Trạng thái code: 7 story `ĐÃ CÓ` (ALL-01, ALL-02, ADM-01, ADM-02, SUP-01, LOC-04, POS-02 phần BR-48); còn lại theo lộ trình E.3.

## 4. Bước 4 — User Flow
Nguồn: `docs/flows/USER-FLOWS.md` (UF-06 → UF-16 và chỉ mục flow ↔ story); UF-01 → UF-05 ở đặc tả mục 6.2, 6.3, 6.7 → 6.9. 16 flow (UF-15 đổi ngôn ngữ, sáng/tối thêm 01/11/2026; UF-16 điều hướng sidebar và ngăn kéo thêm 03/11/2026), mỗi flow có Start/End, Decision, vòng lặp lỗi.

## 5. Bước 5 — Module và I-P-O
Nguồn: `docs/modules/README.md` (danh mục, phụ thuộc) và Gói module `M01 → M13`; I-P-O gốc theo bản FE ở đặc tả mục 5.1 → 5.9.

| Mã | Module | Mã | Module |
|---|---|---|---|
| M01 | auth | M07 | delivery-plan |
| M02 | master-data | M08 | purchase-request |
| M03 | import | M09 | audit |
| M04 | position, demand-override | M10 | transfer |
| M05 | dashboard | M11 | data-freshness |
| M06 | blocks | M12 | giao-dien-da-ngon-ngu (chỉ client: VI/EN, sáng/tối) |
| | | M13 | giao-dien-thuong-hieu (chỉ client: màu LHU, Roboto, phẳng, sidebar) |

## 6. Bước 6 — Cách làm với AI (Vibe Coding)
- **Tài liệu bắt buộc đọc:** `CLAUDE.md`, `AGENTS.md`, `.agent/rules.md`, `docs/tien-do.md`, Gói module của module được giao, `USER-STORIES.md` (story, AC được giao), `business-rules.md` (chỉ các mã được link).
- **System Prompt và mẫu 3 lệnh theo module (SP → API → giao diện):** `docs/modules/PROMPT-MAU.md`.
- **Khóa stack:** NestJS + TypeORM gọi stored procedure + SQL Server (mức tương thích 150) + React 19 + Tailwind 4; Clean Architecture 3 lớp (đặc tả E.0); thư viện trong `DANH-SACH-CONG-NGHE-XIN-DUYET.md`. Không tự thêm thư viện, không đổi stack (`.skill/skill.md` mục 2).
- **Kiểm soát:** mỗi task một nhánh `feat/bNN-…`, một PR; skill `implement-feature`, `verify-change`; AC đối chiếu bằng test; `NOT_RUN` khi chưa chạy. Điều kiện bắt đầu code một module: "sẵn sàng code" (WP7).

## 7. Câu hỏi còn mở ảnh hưởng SRS
Nguồn duy nhất: `docs/open-questions.md`. Đang chặn hoặc chờ: Q-003 (chống ghi đè lưới, trước bước 10), Q-004 (mức kiểm chéo, trước bước 5), Q-005, Q-006, Q-N02 → Q-N04 (giảng viên; Q-N05 đã chốt 01/11/2026), BR-52 và F08b `PROPOSED`, thời gian dự phòng debug (Q-019).

## 8. Danh sách kiểm tay khi sửa nguồn (chống lệch SRS)
Sau mỗi PR đổi một trong các nguồn dưới đây, kiểm dòng tương ứng của file này:
- [ ] Đổi mục 1 hoặc 1.1 của đặc tả (số đo, khả thi) → cập nhật mục 1.
- [ ] Đổi ma trận quyền (`roles-permissions.md`, 5a) → cập nhật mục 2 (số quyền mỗi vai trò).
- [ ] Thêm hoặc đổi trạng thái story (`USER-STORIES.md`) → cập nhật mục 3 (số story, `ĐÃ CÓ`).
- [ ] Thêm flow → cập nhật mục 4.
- [ ] Thêm hoặc đổi module (`docs/modules/`) → cập nhật mục 5.
- [ ] Đổi stack hoặc quy trình (`AGENTS.md`, `.agent/rules.md`) → cập nhật mục 6.
- [ ] Chốt hoặc mở câu hỏi (`open-questions.md`) → cập nhật mục 7.
