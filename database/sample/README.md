# Dữ liệu mẫu để dùng thử và chấm bài

Bộ nhỏ để nạp vào PremixTrack qua màn **Nạp dữ liệu** sau khi đã dựng CSDL và tạo tài khoản ADMIN (xem `README.md` ở gốc repo, phần "Build đầy đủ từ đầu").

## Nguồn gốc

**Dữ liệu tự tạo hoàn toàn** (không phải dữ liệu thật của doanh nghiệp nào): chủ dự án xác nhận ngày 06/12/2026. Tên nhà cung cấp, người tạo chứng từ, hãng vận tải, biển số, số PO, số TO trong các file đều là giá trị giả. Tên file theo mẫu xuất của ERP D365 để đúng định dạng nạp. Bản gốc là bộ mô phỏng của chủ dự án (thư mục `docs/MOCK_DT/`, không đưa vào repo); đây là bản chép một ngày chốt. Thuộc tính tác giả trong file Master đã xóa. Tổng dung lượng khoảng 169 KB.

Ngoại lệ `.gitignore` cho riêng thư mục này (dòng `!database/sample/Week*Logistic constraints*.xlsx`): repo mặc định chặn file Forecast `Week*Logistic constraints*.xlsx` vì file thật không được commit; file ở đây là dữ liệu giả đã xác nhận.

## Danh sách file

| File | Nạp ở tab | Ghi chú |
|---|---|---|
| `Master Data.xlsx` | Master Data | 5 sheet: Plants, Items, Plant Items, Vendors, Vendor Items |
| `ngay-chot-311026/On Hand (Cut off 06h 311026).xlsx` | Bộ ngày chốt | Tồn kho (On Hand) |
| `ngay-chot-311026/Inventory Movement Report 311026.xlsx` | Bộ ngày chốt | Nhập xuất tồn lũy kế tháng |
| `ngay-chot-311026/PO Pending (Cut off 06h 311026).xlsx` | Bộ ngày chốt | PO còn mở |
| `ngay-chot-311026/PO receipt 301026-301026.xlsx` | Bộ ngày chốt | Phiếu nhận hàng |
| `ngay-chot-311026/TransferOrderInquiryTmp_63928998.xlsx` | Bộ ngày chốt | Điều chuyển nội bộ (TO) |
| `Week 44 2026 Logistic constraints & RM usages 30102026.xlsx` | Forecast | Dự báo nhu cầu, tuần 44, ngày lập 30/10/2026 |

Ngày chốt của bộ: file ERP "Cut off 06h 31/10/2026" mang số liệu cuối ngày **30/10/2026**, nên hệ thống đề xuất ngày chốt `2026-10-30` (ngày chốt C = ngày cắt − 1).

## Thứ tự nạp

1. Đăng nhập bằng ADMIN, mở **Nạp dữ liệu → Master Data**, chọn `Master Data.xlsx`, bấm **Xem trước** rồi **Ghi**. Phải làm đầu tiên vì các file sau tra nhà máy, nguyên liệu theo Master.
2. Tab **Bộ ngày chốt**: chọn **cả 5 file** trong `ngay-chot-311026/` cùng lúc, **Xem trước**, **Ghi**.
3. Tab **Forecast**: chọn file `Week 44 …`, tháng nhu cầu để mặc định (`2026-10`), **Xem trước**, **Ghi**.

Sau đó Bảng điều khiển và Bảng vị thế có dữ liệu theo ngày chốt 30/10/2026. Lưu ý: ngày này đã cũ so với hôm nay nên có thể hiện thanh cảnh báo "dữ liệu cũ" (quy tắc `BR-48`), đó là hành vi đúng.

## Kết quả mong đợi khi Xem trước

Đối chiếu bằng cách chạy bộ phân tích nạp thật của server (không cần CSDL) trên chính các file này ngày 06/12/2026: **không có lỗi, không có cảnh báo**, `canCommit = true`.

| Lần nạp | Số dòng đọc | Số dòng ghi | Ghi chú |
|---|---|---|---|
| Master Data | Plants 6, Items 26, Plant Items 72, Vendors 14 (Vendor Items 51) | cả file | 6 nhà máy (DN, BD, VL2, HG, BD1, BD2), 26 nguyên liệu, 72 cặp theo dõi |
| On Hand | 71 | 70 | 1 dòng bỏ qua có chủ đích (dòng TRANSIT chỉ dùng kiểm chéo) |
| Inventory Movement | 72 | 72 | |
| PO Pending | 33 | 33 | Không có nhà cung cấp mới |
| PO receipt | 3 | 3 | Khoảng ngày 30/10/2026 |
| Transfer (TO) | 58 | 58 | |
| Forecast | 66 | 66 | Tuần 44, tháng 2026-10, đủ 6 nhà máy |

Nạp lại đúng file đã nạp thì bước Xem trước báo file đã được nạp (so theo mã băm nội dung).
