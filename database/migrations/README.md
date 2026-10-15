# Migration (GV-04)

Thư mục này chứa mọi thay đổi schema sau baseline `database/schema/PremixTrack_V3_Schema.sql`.

- Đặt tên `NNN_<mô-tả-ngắn>.sql`, đánh số tăng dần, ví dụ `001_fact_Purchase_Need.sql` (Phụ lục A.13, bước 15).
- Mỗi lần đổi schema phải sửa cùng lúc 3 nơi: migration, ERD (`database/schema/PremixTrack_V3_ERD.mermaid`) và `database/baseline.json` (số CHECK, FK, UNIQUE, danh sách cột).
- Không sửa migration đã chạy, không `DROP` bảng đang có dữ liệu. Không đổi tên bảng, cột của FE (K3).
- Chạy bằng `sqlcmd -f 65001`, và chỉ chạy khi chủ dự án đã duyệt (skill `change-database`).

Bước 0 chưa có migration nào: các chỉnh sửa theo Phụ lục A được viết thẳng vào baseline, vì database chưa có dữ liệu.
