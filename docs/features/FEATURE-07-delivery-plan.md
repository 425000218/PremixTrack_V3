# FEATURE-07 — Kế hoạch giao hàng
Status: IMPLEMENTED (TASK-028 DONE, chủ dự án duyệt 10/10/2026)
Owner: chủ dự án
Source: M03 ("kế hoạch giao hàng theo ngày, đối chiếu lượng đã nhận"); SQL `fact_Delivery_Plan`; file tham khảo `Pre_W...RMdeliveryplan`
Ưu tiên: **M**, làm trước FEATURE-08 (Q-002 chốt 10/10/2026) · Sprint 4 · Task: `tasks/TASK-028.md`

## Mục tiêu và phạm vi
Thay file theo dõi tay bằng lưới nhập lượng dự kiến NCC giao theo ngày, tự so với phiếu nhận.
- Trong: nhập, sửa, xóa kế hoạch theo ngày trên lưới tuần; đã nhận và còn thiếu theo ngày, tuần; cảnh báo vượt PO còn lại.
- Trong (TASK-030, Q-039 a): mở lưới từ khung chi tiết của bảng vị thế — nút "+ Lịch giao" trên dòng PO, nút chung không PO (ADMIN, PLANNER) → lưới lọc sẵn cặp, tuần hiện tại, thêm sẵn một dòng; chỉ giao diện, lưu qua `PUT /delivery-plans` như cũ. Luồng: `ui/screens-flows.md` mục 2 (3a).
- Trong (TASK-036, Q-039 b, BR-36b, BR-36c): nút **"Đề xuất"** trên lưới (ADMIN, PLANNER) → `GET /delivery-plans/suggestions` → dòng nháp (nền tím, nhãn "Nháp", ⓘ giải thích từng ô, "trễ so với mốc dd/mm") cho mọi cặp trong bộ lọc; dòng đã lưu giữ nguyên, PO đã có dòng trong tuần → điền ô trống của dòng đó (ô đã có số giữ số, báo lại); bấm lại thay nháp cũ; khung báo thiếu nguồn, tuần đã qua, chưa có ngày chốt, lần giao trước tuần. Nháp sửa, đổi PO, xóa được; chỉ ghi khi Lưu (`PUT` như cũ). Rời lưới khi còn thay đổi → hộp xác nhận. Kế hoạch không PO trừ vào PO cùng NCC (BR-36c).
- Chưa làm: gom xe, tối ưu tải (Q-051 để dự án mới); ngày lễ; gửi email NCC; tự dồn lịch khi giao thiếu; danh sách cần mua từ báo thiếu: đã làm ở bản 3 (F08b, bước 15, 27/10/2026): nút "Đưa vào danh sách cần mua" ở khung thiếu nguồn, xem `M08-purchase-request.md`.

## Người dùng
ADMIN, PLANNER sửa; mọi vai trò xem (FACTORY: nhà máy được gán).

## Đầu vào (mỗi dòng lưới)
| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| factoryId, materialId, supplierId | Có | |
| poNumber | Không | Chọn từ PO pending của cặp đó |
| Lượng theo từng ngày | Có ít nhất một ngày | Nhập và hiển thị **tấn**, lưu kg (BR-33); > 0 |
| note | Không | Ví dụ ghi chú xe |

## Luồng thành công
1. Chọn tuần → thấy lưới (dòng: NM, NL, NCC, PO; cột: ngày) với kế hoạch đã lưu, lượng đã nhận từ POR.
2. Sửa ô → Lưu → toàn bộ lưới tuần ghi trong một transaction.
3. Hiện còn thiếu = kế hoạch − đã nhận theo ngày và tổng tuần.

## Quy tắc và quyền
BR-36, BR-36a, BR-36b, BR-36c (đề xuất, TASK-036); BR-26, BR-26a, BR-26b (đối chiếu: có PO theo số PO/PAG, không PO theo NCC; lệch ngày bù trừ ở tổng tuần), BR-26c (lưới 1 tuần, tấn, quyền sửa), BR-18a (lượng nhận).

## Lỗi và trường hợp biên
Trùng khóa khi có PO (409); tổng kế hoạch của một PO lớn hơn `RemainingQtyKg` mới nhất → cảnh báo, vẫn cho lưu (BR-26d); giao lệch ngày: hiện ở ngày nhận thực tế, tổng tuần bù trừ (BR-26b).

## Acceptance Criteria
- AC-07.01: Lưu lưới tuần rồi tải lại → giống hệt.
- AC-07.02: Kế hoạch 20.000 kg ngày D, POR nhận 15.000 kg ngày D cùng PO → đã nhận 15.000, còn thiếu 5.000.
- AC-07.03: Người FACTORY không lưu được (403), xem được nhà máy của mình.
- AC-07.04: Lỗi khi lưu một dòng → không dòng nào của lần lưu đó được ghi.

## Vị trí trong kiến trúc
Domain: `DeliveryPlanLine`, hàm thuần `reconcile(planLines, receipts)`. Application (TASK-028): `GetDeliveryPlanWeekService`, `SaveDeliveryPlanWeekService` (lưu cả lưới tuần; xóa dòng = bỏ khỏi lưới rồi lưu, không có service xóa riêng), `ListPlanPoOptionsService`. UI: lưới tuần mới; chỉ tham khảo bố cục `WeeklyDispatchPlanner.tsx` cũ, không giữ logic gom xe.

## Liên kết
API: `architecture/api-contract.md` (FEATURE 07). Dữ liệu: DM-02 trong `architecture/data-model.md`.

## Câu hỏi chưa chốt
Không còn (Q-002, Q-004 đã chốt). Q-027 đã chốt 11/10/2026 (c): kế hoạch giao là tầng 1 của dự phóng tồn (BR-34, TASK-031), không đổi FEATURE-07.
