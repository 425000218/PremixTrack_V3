# Migration (GV-04)

Thư mục này chứa mọi thay đổi schema sau baseline `database/schema/PremixTrack_V3_Schema.sql`.

## Vai trò của thư mục này (đọc trước khi chạy)

- **Baseline đã gộp sẵn migration `001` → `012`.** `PremixTrack_V3_Schema.sql` (bảng, cột, ràng buộc) và `database/seed/` (mã quyền, dòng cấu hình) đã chứa kết quả của cả 12 file dưới đây.
- **Dựng database mới KHÔNG chạy migration nào.** Chỉ chạy `run-sql.ps1` theo thứ tự `schema` → `login` → `seed` → `procedures` (xem `README.md` ở gốc repo). Các migration viết theo kiểu chạy lại được nên chạy thừa không hỏng dữ liệu, nhưng không có tác dụng và không cần.
- **Migration chỉ dùng để nâng cấp một database đã dựng từ baseline cũ hơn** (chủ yếu máy đã triển khai trước đây): sao lưu, rồi chạy các file còn thiếu theo đúng thứ tự số. Đầu mỗi file ghi nội dung, điều kiện chạy và cách hoàn tác. Bảng tóm tắt từng migration: `docs/THIET-KE-CSDL.md` mục 7.
- Từ nay mọi thay đổi schema thêm migration `013`, `014`… (và sửa baseline cùng lúc, như dưới đây).

## Quy tắc

- Đặt tên `NNN_<mô-tả-ngắn>.sql`, đánh số tăng dần, ví dụ `013_fact_Something.sql` (Phụ lục A.13, bước 15).
- Mỗi lần đổi schema phải sửa cùng lúc 4 nơi: migration, `database/schema/PremixTrack_V3_Schema.sql` (để database mới dựng ra đã đúng), ERD (`database/schema/PremixTrack_V3_ERD.mermaid`) và `database/baseline.json` (số CHECK, FK, UNIQUE, danh sách cột); rồi chạy `node database/scripts/gen-data-dictionary.mjs` để cập nhật `docs/THIET-KE-CSDL.md`.
- Không sửa migration đã chạy, không `DROP` bảng đang có dữ liệu. Không đổi tên bảng, cột của FE (K3).
- Chạy bằng `sqlcmd -f 65001`, và chỉ chạy khi chủ dự án đã duyệt (skill `change-database`).
