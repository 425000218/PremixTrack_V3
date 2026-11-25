# M11 — `data-freshness` (BR-48 Dữ liệu cũ)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** **Đã code** (PR #12). Nguồn: BR-48, Q-014, `docs/plans/TASK-B06-plan.md`.

## 1. Story và AC
POS-02 (phần BR-48). AC: `AC-POS-02.1`, `AC-POS-02.2` (`ĐÃ CÓ`); `AC-POS-02.3`, `.4` thuộc M04.

## 2. Flow
UF-11a.

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Kiểm dữ liệu cũ (`GET /data-freshness`) | — ("hôm nay" lấy từ `AppClock`, G9) | `usp_DataFreshness_Get` trả ngày chốt mới nhất của bộ 5 file (không tính Master, Forecast, BR-38) và `StaleDataDays`; `domain/dataFreshness.ts`: báo khi hôm nay − ngày chốt > N | 200: `isStale`, `hasData`, ngày chốt, ngưỡng, hôm nay; chưa nạp → `hasData = false`, không báo; ngày chốt tương lai → không báo; 401; 403 thiếu cả `dashboard.view` và `position.view` |

## 4. SP và migration
`usp_DataFreshness_Get`. Từ 26/11/2026 (B6, `AC-LAY-08.x`) phản hồi thêm `imports[]`: lần nạp gần nhất của 6 loại file (`usp_Import_GetLatest` có sẵn) cho thẻ "Ngày chốt" ở thanh trên; các trường cũ giữ nguyên. Cột `StaleDataDays` có sẵn (PR #7). Chưa có màn hình sửa `StaleDataDays` (thuộc M02, `AC-ADM-05.4`).

## 5. Quyền và phạm vi nhà máy
`dashboard.view` hoặc `position.view`. Không lọc theo nhà máy (dữ liệu toàn hệ thống).

## 6. Danh sách (GV-08)
Không có danh sách.

## 7. Audit
Không (chỉ đọc).

## 8. Swagger
`GET /data-freshness`.

## 9. Test (đã có)
Domain `unit/dataFreshness.test.ts` (biên bằng N, tương lai, chưa nạp); API `e2e/dataFreshness.e2e.test.ts`; CSDL `db/dataFreshness.db.test.ts`. Chưa chạy: thanh ở trạng thái "dữ liệu mới" trên giao diện (chỉ có test thuần và e2e).

## 10. Phụ thuộc
`auth` (decorator); `transfer` ở mức `domain/` (hàm `daysBetween` của `transferStatus.ts`, được phép vì domain import domain; nên chuyển sang `common/` nếu có module thứ ba cần, ghi nhận, chưa sửa). Dữ liệu do `import` ghi. Thanh cảnh báo gắn thêm vào Bảng điều khiển (M05) và Vị thế (M04) khi hai màn hình đó có.
