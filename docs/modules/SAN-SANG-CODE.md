# Điều kiện "sẵn sàng code" (Definition of Ready) và kết quả chạy thử

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP7). Điều kiện đã ghi vào `AGENTS.md` mục "Bắt đầu" và skill `implement-feature`; file này là bản đầy đủ kèm kết quả đối chiếu các module.

## 1. Năm điều kiện

| # | Điều kiện | Cách kiểm |
|---|---|---|
| 1 | Gói module `docs/modules/M<nn>-*.md` đủ 10 mục | Đọc mục lục của file; không có mục trống hoặc "chưa" không kèm lý do |
| 2 | Mọi AC của task có mã `AC-<US>-<n>` và trỏ được tới BR, quyền | `USER-STORIES.md`, `TRUY-VET-AC.md` |
| 3 | Không còn câu hỏi `NEEDS_CONFIRMATION` **chặn** module | `docs/open-questions.md`; phần bị chặn ghi `Q-xxx`, làm phần độc lập |
| 4 | Mã quyền task dùng đã có trong ma trận | `docs/domain/roles-permissions.md` (bước 5a đã đổi seed và code; DB cũ cần migration 003) |
| 5 | Chủ dự án đã duyệt Gói module | Ghi "đã duyệt ngày …" ở đầu Gói module khi duyệt |

Thiếu điều kiện nào thì dừng, báo điều kiện thiếu. Không tự viết thay phần cần chủ dự án duyệt.

## 2. Chạy thử trên module mẫu: M11 (`data-freshness`, BR-48)

M11 đã code và merge (PR #12). Đối chiếu ngược để kiểm "điều kiện có đủ để làm đúng quy trình không":

| # | Kết quả | Bằng chứng |
|---|---|---|
| 1 | PASS | `M11-data-freshness.md` đủ 10 mục |
| 2 | PASS | `AC-POS-02.1`, `.2` có BR-48; `TRUY-VET-AC.md` mục 1 trỏ tới `e2e/dataFreshness.e2e.test.ts`, `unit/dataFreshness.test.ts`, `db/dataFreshness.db.test.ts` |
| 3 | PASS | Q-014 `CONFIRMED` (có báo, N = 2) |
| 4 | PASS | Quyền `dashboard.view` hoặc `position.view` có trong ma trận |
| 5 | PASS | Dòng "Đã duyệt ngày 26/10/2026" ở đầu `M11-data-freshness.md` |

Điểm rút ra: điều kiện 2 kiểm được hoàn toàn bằng tài liệu; điều kiện 5 cần một dòng "đã duyệt ngày …" mới kiểm được. Quy ước: chủ dự án ghi dòng đó vào đầu Gói module khi duyệt.

## 3. Đối chiếu các module chưa code (26/10/2026)

Điều kiện 1 và 2: đạt cho cả M01 → M11 (WP5). Điều kiện 5: chủ dự án đã duyệt cả 11 Gói module ngày 26/10/2026; cột dưới chỉ còn điều kiện 3, 4.

| Module (bước E.3) | Điều kiện 3, 4: còn thiếu gì | Làm được ngay sau khi duyệt? |
|---|---|---|
| 5a: M01 ma trận quyền, mã `audit.view`, BR-52, BR-53 | Hành vi BR-52, BR-53 đã `CONFIRMED`; **tên tham số** (`confirmDeactivate`) và **khóa JSON** của nhật ký là `PROPOSED`: chốt khi bắt đầu 5a | **Có, đã chốt tên tham số và khóa JSON (26/10/2026, `business-rules.md` BR-52, BR-53)** |
| M03 F03b (bước 5) | Q-004 (mức kiểm chéo): chưa chốt thì làm theo (a) giữ `WARNING`, ghi rõ khi bàn giao | Có, kèm chấp nhận (a) |
| M04 F04a (bước 6), M05 F05 (bước 7) | Cần 5a trước (Q16); BR-49 → BR-51 mặc định đã chốt, thuộc bước 12 | Có sau 5a |
| M06 F06 (bước 8) | Cần 5a (FACTORY thêm `block.create`, `block.release` đã có; ADMIN bỏ) | Có sau 5a |
| M02 F02b (bước 9) | BR-52 tên tham số (như trên); `factory-material.edit` sang PLANNER ở 5a | Có sau 5a |
| M07 F07 (bước 10) | **Q-003** (chống ghi đè lưới) chốt trước bước 10; lưới không phân trang cần hỏi giảng viên (đặc tả E.2) | Chưa: chờ Q-003 |
| M08 F08 (bước 11) | Không | Có sau 5a, bước 6 |
| M04 F04b (bước 12) | Cờ BR-49 → BR-51 cần domain và test đáp án tính tay mới (G4) | Có sau bước 6 |
| M04 F04c (bước 13) | Phụ thuộc bước 10 | Đã code 27/10/2026 (Q-024, Q-025 đã chốt) |
| M09, M01 F01c (bước 14) | Không | Có sau 5a |
| M08 F08b (bước 15) | Q-027, Q-028 `CONFIRMED` 27/10/2026; bảng `fact_Purchase_Need`, mã `purchase-need.*` đã duyệt | Có (đã duyệt 27/10/2026); bước 1 (CSDL) soạn xong, chờ chủ dự án chạy |
