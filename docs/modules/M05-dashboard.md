# M05 — `dashboard` (F05 Bảng điều khiển)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** Chưa code (có `domain/summarizeByLevel.ts`, chưa có test). Nguồn: đặc tả 5.5. Chỉ đọc, **không tính lại** DOI, mức (G3).

## 1. Story và AC
VIE-01. AC: `AC-VIE-01.1 → .4`. Q-017: không đưa "tỷ lệ hàng bị khóa"; chỉ "Tồn bị khóa: số cặp, tổng kg".

## 2. Flow
UF-09 (điểm vào từ ô mức, ô cặp), UF-11a (thanh dữ liệu cũ, BR-48).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Tổng quan `PROPOSED` (`GET /dashboard/summary`) | snapshotDate (mặc định mới nhất), factoryId, category, group | Lấy kết quả của `position` tại C sau lọc; `summarizeByLevel` đếm theo mức, dựng ma trận NL × NM, đếm tồn bị khóa (số cặp, tổng kg), cờ dữ liệu (không đếm cờ thông tin), lần nạp gần nhất | 200: số cặp theo 4 mức (+ không nhu cầu), ma trận, tồn bị khóa, cờ, ngày chốt, lần nạp gần nhất; 404 hoặc trạng thái trống khi chưa nạp; 403 ngoài phạm vi; 400 |
| Bấm ô mức, ô cặp | — | Giao diện chuyển sang bảng vị thế với bộ lọc (không gọi API mới) | Bộ lọc giữ NM, Category, Nhóm |

## 4. SP và migration
Dùng lại `usp_Position_LoadSnapshot`; thêm `usp_Import_GetLatest` (lần nạp mới nhất mọi loại file). Không đổi schema.

## 5. Quyền và phạm vi nhà máy
`dashboard.view` (4 vai trò, Q-010). FACTORY chỉ thấy cột nhà máy của mình (AC-05.03). API ghi không có; gọi ghi với VIEWER → 403.

## 6. Danh sách (GV-08)
Không có danh sách quản lý (ma trận, ô tổng): đặc tả E.2. Bảng vị thế (đích khi bấm ô) theo M04.

## 7. Audit
Không (chỉ đọc).

## 8. Swagger
`GET /dashboard/summary` (dự kiến).

## 9. Test phải có
Domain: `summarizeByLevel` (chưa có test; đáp án tính tay: tổng các ô mức = số dòng bảng vị thế cùng bộ lọc, AC-VIE-01.3). API: 401, 403 ngoài phạm vi, FACTORY chỉ thấy NM mình. Giao diện: trạng thái trống, ma trận tô màu, cuộn 375px không ngang.

## 10. Phụ thuộc
`position` (hàm tính, SP). Không phụ thuộc module khác. `data-freshness` (thanh BR-48) dùng chung ở giao diện.
