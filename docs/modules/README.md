# Gói module — PremixTrack V3 (bước 5 của quy trình 6 bước)

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP5). Mỗi module có một file `M<nn>-<tên>.md` là **Gói module** gồm 10 mục. Chưa có Gói module đủ 10 mục thì module chưa "sẵn sàng code" (điều kiện chốt ở WP7).

Quy tắc: không chép nội dung `BR-xx` (chỉ dẫn mã, nguồn `docs/domain/business-rules.md`); không chép lại câu chữ story và AC (chỉ dẫn mã, nguồn `docs/chuyen-giao/USER-STORIES.md`); flow ở `docs/flows/USER-FLOWS.md`; quyền ở `docs/domain/roles-permissions.md`. Đường dẫn API và tên SP của module chưa code là **dự kiến** (`PROPOSED`); tên SP theo `usp_<Module>_<HànhĐộng>`; Swagger sinh từ code sẽ là bản chính thức (GV-12).

## 1. 10 mục của một Gói module

1. Story và AC · 2. Flow · 3. I-P-O từng chức năng (kèm mã HTTP) · 4. SP và migration · 5. Quyền và phạm vi nhà máy · 6. Danh sách phân trang, sắp xếp, lọc, tìm (GV-08) · 7. Hành động ghi audit (GV-09) · 8. Endpoint Swagger (GV-12) · 9. Test phải có (domain, API, CSDL) · 10. Phụ thuộc module khác.

## 2. Danh mục module

| Mã | Module (thư mục `server/src/modules/`) | Chức năng (đặc tả) | Bước E.3 | Trạng thái code |
|---|---|---|---|---|
| M01 | `auth` | F01 Xác thực, tài khoản, phân quyền | 1, 2, 14 | F01a, F01b, F01c đã có |
| M02 | `master-data` | F02 Danh mục, cấu hình | 3, 9 | F02a đã có; F02b chưa |
| M03 | `import` | F03 Nạp dữ liệu | 4, 5 | F03a đã có; F03b chưa |
| M04 | `position`, `demand-override` | F04 Vị thế, nhu cầu sửa tay, dự phóng, đề xuất lịch | 6, 12, 13 | F04a (bước 6), F04b (bước 12), F04c (bước 13, 27/10/2026) đã có |
| M05 | `dashboard` | F05 Bảng điều khiển | 7 | Đã có (bước 7, 26/10/2026) |
| M06 | `blocks` | F06 Tồn bị khóa | 8 | Có (bước 8; SP chờ chủ dự án chạy) |
| M07 | `delivery-plan` | F07 Kế hoạch giao | 10, 13 | Lưới tuần: đã có (bước 10, 27/10/2026). "Đề xuất" (F04c): đã có (bước 13, 27/10/2026) |
| M08 | `purchase-request` | F08 Đề nghị mua, F08b Danh sách cần mua | 11, 15 | F08: đã code (bước 11); F08b: đã code (bước 15, 27/10/2026) |
| M09 | `audit` (dùng chung `common/audit`) | Nhật ký thao tác (F01c) | 14 | Ghi: đã có (`usp_Audit_Write`); xem: đã có (bước 14) |
| M10 | `transfer` | Tra cứu Điều chuyển nội bộ | — (PR #8) | Đã có |
| M11 | `data-freshness` | BR-48 Dữ liệu cũ | 12 (phần BR-48) | Đã có |
| M12 | `giao-dien-da-ngon-ngu` (chỉ `client/src/i18n/`, `client/src/theme/`; không có thư mục ở `server/`) | Giao diện VI/EN và sáng/tối (US-ALL-04, US-ALL-05; Q-059) | Task i18n T1 → T4 (`docs/plans/TASK-I18N-plan.md`), ngoài lộ trình E.3 | Chưa code (Gói module v1.0 01/11/2026) |

| M13 | `giao-dien-thuong-hieu` (chỉ `client/src/theme/brand.css`, `client/src/layout/`, `client/src/ui/`, `client/public/fonts/`, `client/public/brand/`; không có thư mục ở `server/`) | Nhận diện ĐH Lạc Hồng, giao diện phẳng, khung sidebar (US-ALL-06, US-ALL-07; Q-060) | Mốc UI M1 → M4 (`docs/plans/TASK-UI-BRAND-plan.md`), ngoài lộ trình E.3 | Chưa code (Gói module v1.0 03/11/2026) |
| M14 | `transfer-request` | F09 Đề nghị điều chuyển (bổ sung 16/11/2026) | TASK-TR | Chưa (duyệt 16/11/2026; chờ migration 009) |
| M15 | `reports` | F10 Báo cáo: năm tab R1 → R5, mã `report.view` (bổ sung 20/11/2026) | M15 bước B1 → B6 (`M15-reports.md` mục 10.1) | Chưa (Gói module v1.0 20/11/2026, chủ dự án duyệt 20/11/2026, sẵn sàng code; phụ thuộc `position/domain`, `master-data`, `auth`, không module nào import `reports`) |

Ghi chú: `health` là module kỹ thuật (kiểm tra sức khỏe), không có story, không có Gói module. M12 và M13 là module cắt ngang chỉ ở phía client, không có SP, API, quyền; nên không nằm trong bảng phụ thuộc `import` giữa `server/src/modules/` ở mục 3.

## 3. Bảng phụ thuộc giữa module (Low Coupling)

**Phụ thuộc mã nguồn hiện có** (đo bằng `import` giữa các thư mục `modules/`, 26/10/2026; `auth` ở đây chỉ là decorator, Guard dùng chung):

| Module | Import từ module khác |
|---|---|
| auth | — |
| master-data | auth |
| import | auth |
| transfer | auth, master-data |
| data-freshness | auth, transfer |
| position | import, master-data |
| demand-override | import, position |
| dashboard | position |
| blocks, delivery-plan, purchase-request | import |

Kiểm tra vòng: không có vòng (`auth` là nút lá; `dashboard → position → import → auth`; `demand-override → position`). Mọi module mới phải giữ DAG này.

**Phụ thuộc dữ liệu** (qua CSDL, không import mã): `position` đọc dữ liệu do `import` ghi (On Hand, Movement, PO, TO, Forecast), do `blocks`, `demand-override`, `delivery-plan` ghi, danh mục của `master-data` (một SP `usp_Position_LoadSnapshot` trả nhiều tập kết quả). `dashboard` và đề xuất lịch giao dùng lại kết quả của `position`, không tính lại (G3).

**Quy tắc cho module mới:**
- Hai module chỉ nói chuyện qua CSDL (SP), hoặc qua một service được export có interface ở `ports.ts`; không import `repositories/` của module khác.
- `dashboard`, `position`, `purchase-request` chia sẻ **một nơi tính** ở `domain/` của `position` (G3).
- `domain/` chỉ import `domain/` khác và `src/common/errors.ts`.
- Mọi module gọi `common/audit` để ghi nhật ký; không module nào tự ghi `sys_Audit_Log`.

## 4. Mẫu I-P-O (theo PDF)

Mỗi chức năng một dòng:

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Tên chức năng | Trường vào, kiểu, giới hạn | Quy tắc `BR-xx`, thuật toán, thứ tự kiểm; SP gọi | Mã HTTP kèm nội dung: 200/201/204 thành công; 400 sai dữ liệu; 401 chưa đăng nhập; 403 thiếu quyền hoặc ngoài phạm vi; 404; 409 |

Mã lỗi nghiệp vụ của SP: `THROW 50400/50401/50403/50404/50409` (G7) → HTTP 400/401/403/404/409.

## 5. Điều kiện sẵn sàng code, mẫu prompt

Điều kiện và kết quả đối chiếu: `SAN-SANG-CODE.md`; mẫu lệnh: `PROMPT-MAU.md`.

