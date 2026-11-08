# FEATURE-08 — Đề nghị mua
Status: IMPLEMENTED (TASK-029 DONE, chủ dự án duyệt 11/10/2026; phần C tự khớp PO chưa làm)
Owner: chủ dự án
Source: M03 ("xuất danh sách đề nghị mua"); handoff mục 5 (quy tắc mua); SQL `fact_Purchase_Request`; Báo cáo A cột "Arrange More" (`plans/PLAN-002-phu-luc-bao-cao-tong-hop.md`)
Ưu tiên: **M** (gợi ý, tạo, xuất, đổi trạng thái tay) theo M03, Q-002 chốt 10/10/2026; C (tự khớp PO) · Sprint 4, sau FEATURE-07 · Task: `tasks/TASK-029.md`

## Mục tiêu và phạm vi
Từ các cặp CRITICAL và WARNING, gợi ý số lượng theo quy tắc bảng tính hiện tại, cho Planner sửa, rồi xuất Excel gửi bộ phận mua hàng.
- Trong: gợi ý, tạo, xuất Excel, đổi trạng thái thủ công.
- Chưa làm: thuật toán nâng cao (thay thế NL, thời gian giao NCC), giá, phê duyệt nhiều cấp, email.

## Người dùng
ADMIN, PLANNER.

## Đầu vào
| Trường | Bắt buộc | Kiểm tra |
|---|---|---|
| factoryId, materialId | Có | |
| requestedQtyKg | Có | > 0 (mặc định = gợi ý) |
| supplierId | Không | |
| needByDate | Không | ≥ ngày tạo |

## Luồng thành công
1. Mở trang → danh sách cặp có gợi ý > 0 tại ngày chốt (BR-25, BR-25a), kèm số liệu để hiểu gợi ý (DOI, tiêu hao/ngày, lượng BR-25, PO chưa giao, đang SENT).
2. Chọn, sửa số lượng; NCC và ngày cần đã điền sẵn, sửa được (NCC = NCC của dòng PO Pending gần nhất của cặp; ngày cần = ngày dự kiến hết hàng, sớm hơn hôm nay thì lấy hôm nay) → Tạo → mỗi đề nghị có mã tự sinh duy nhất, trạng thái SENT.
3. Chọn đề nghị → Xuất Excel (mã, NM, NL, NCC, kg, ngày cần).
4. Khi PO được tạo trên D365 → đổi MATCHED kèm số PO (thủ công; tự khớp là phần C). Đề nghị không còn cần → EXPIRED hoặc CANCELLED (BR-27a).

## Quy tắc và quyền
BR-08, BR-25 (mốc theo `cfg_System`), BR-25a, BR-27, BR-27a, BR-33 (kg). Quyền: ADMIN, PLANNER (`roles-permissions.md`).

## Lỗi và trường hợp biên
Gợi ý bằng 0 thì không hiện; NO_DEMAND không gợi ý; MATCHED thiếu số PO (400); đổi trạng thái của đề nghị không còn SENT (409, BR-27a); một dòng tạo lỗi → không ghi dòng nào.

## Acceptance Criteria
- AC-08.01: Cặp có DOI 6,9 ngày, tiêu hao 100 kg/ngày, không PO pending → gợi ý 1.000 kg.
- AC-08.02: Tiêu hao 100 kg/ngày: DOI 14,9 → 800 kg; DOI đúng 15 → 800 kg (Q-038, sửa 10/10/2026); DOI 15,1 → không gợi ý.
- AC-08.03: Cặp đã có đề nghị SENT 500 kg → gợi ý giảm 500 kg.
- AC-08.04: File Excel xuất đọc lại đúng số dòng và số kg.
- AC-08.05: Đổi sang MATCHED không có số PO → 400.
- AC chi tiết của lần làm: AC-T29.01 → AC-T29.07 ở `tasks/TASK-029.md`.

## Vị trí trong kiến trúc
Domain: `PurchaseRequest` (chuyển trạng thái), `suggestPurchaseQty` (ở module position), `generateRequestCode`. Application: `GetPurchaseSuggestions`, `CreatePurchaseRequests`, `ChangeRequestStatus`, `ExportPurchaseRequests`. Infrastructure: repository, xuất Excel ở server.

## Liên kết
API: `architecture/api-contract.md` (FEATURE 08).

## Câu hỏi chưa chốt
Không còn cho phạm vi M (Q-002, Q-028, Q-038 đã chốt 10/10/2026). Bản sau: đặt-tới-mức (Q-029 chốt 11/10/2026: số ngày an toàn theo cặp BR-35, không làm lượng tối thiểu mỗi chuyến), Q-033 (cờ "cần đặt hàng").
