# M08 — `purchase-request` (F08 Đề nghị mua, F08b Danh sách cần mua)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** F08 đã code ở bước 11 (26/10/2026; route đúng như mục 3, không đổi); F08b: **đã duyệt ngày 27/10/2026 (chủ dự án; Q-027, Q-028 `CONFIRMED`)** và đã code ở bước 15 (27/10/2026: bảng, quyền, 3 SP đã chạy `test:db` 235/235; API `/purchase-needs`; tab "Danh sách cần mua"; nút ở lưới F07). Nguồn: đặc tả 5.8, 5.9, 6.4. F08b (bước 15) cắt đầu tiên khi trễ.

## 1. Story và AC
SUP-07 (F08, bước 11); SUP-10 (F08b, bước 15, đã duyệt 27/10/2026). AC: `AC-SUP-07.1 → .4`, `AC-SUP-10.1 → .3`. Bổ sung 29/11/2026 (Q-132): `AC-SUP-07.17 → .20` cột "Thiếu nguồn 28 ngày" và nút "Dùng số này" ở tab Gợi ý (cách tính riêng của cột, `position/domain/sourceShortage28.ts`).

## 2. Flow
UF-08 (đề nghị mua); UF-14 (danh sách cần mua, F08b).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Gợi ý `PROPOSED` (`GET /purchase-requests/suggestions`) | snapshotDate, factoryId, level, search | Dùng kết quả `position`; `suggestPurchaseQty` BR-25, BR-25a; trừ đề nghị SENT đang có | 200 + meta (gợi ý > 0, kèm mức, DOI, tiêu hao/ngày, PO chưa giao, đang SENT); 403 |
| Tạo `PROPOSED` (`POST /purchase-requests`) | Các dòng: factoryId, materialId, supplierId, kg > 0, needDate ≥ ngày tạo | NCC điền sẵn = NCC của dòng PO Pending gần nhất; mã tự sinh duy nhất (khóa); trạng thái SENT; một dòng lỗi → không ghi dòng nào | 201 + mã; 400; 403; 409 trùng mã |
| Danh sách `PROPOSED` (`GET /purchase-requests`) | page, pageSize, sort, trạng thái, factoryId, khoảng ngày, search (mã) | `usp_PurchaseRequest_List` | 200 + meta; 403 |
| Đổi trạng thái `PROPOSED` (`PUT /purchase-requests/:id/status`) | status, poNumber | BR-27a, đặc tả 6.4: MATCHED bắt buộc số PO; EXPIRED, CANCELLED đổi tay; trạng thái cuối bất biến | 200; 400 thiếu số PO; 409 từ trạng thái cuối; 404; 403 |
| Xuất Excel `PROPOSED` (`POST /purchase-requests/export`) | ids | `usp_PurchaseRequest_GetForExport`; file: mã, NM, NL, NCC, kg, ngày cần (xlsx ở ứng dụng) | 200 file; 400; 403 |
| Danh sách cần mua, F08b (`GET /purchase-needs`) | page, pageSize, sort, status, factoryId, search (mã, tên NL, mã NM) | `usp_PurchaseNeed_List` | 200 + meta; 400; 403 |
| Thêm vào danh sách cần mua, F08b (`POST /purchase-needs`) | **chỉ** factoryId, materialId (Q-027 a: server tự tính lượng thiếu tới hết C+28 + mức an toàn bằng domain, ngày chốt mới nhất; không tin số từ client) | `usp_PurchaseNeed_Upsert`: mỗi cặp một dòng CHỜ (WAITING), thêm lại → cập nhật lượng và ngày chốt | 201 thêm mới; 200 cập nhật dòng CHỜ có sẵn; 400 (cặp không còn thiếu nguồn, cặp chưa gán); 403; 404 |
| Đổi trạng thái cần mua, F08b (`PUT /purchase-needs/:id/status`) | status ∈ CONVERTED, BỎ (DROPPED) | `usp_PurchaseNeed_ChangeStatus`: CHỜ → ĐÃ CHUYỂN hoặc BỎ; hai trạng thái sau là cuối; ĐÃ CHUYỂN chỉ là nhãn, không tự tạo đề nghị mua (5.9) | 200; 400; 403; 404; 409 từ trạng thái cuối |

## 4. SP và migration
F08 (đã soạn, chờ chủ dự án chạy): `usp_PurchaseRequest_List`, `_Create` (TVP `dbo.PurchaseRequestLineList`, sinh mã dưới khóa dải), `_ChangeStatus`, `_GetForExport`. Không đổi schema. F08b (đã chạy lên DB 27/10/2026): `usp_PurchaseNeed_List`, `_Upsert` (`UPDLOCK, HOLDLOCK`), `_ChangeStatus` và **bảng mới** `fact_Purchase_Need` (migration 004; schema, ERD, `baseline.json` sửa cùng lúc: 24 → 25 bảng, 225 → 233 cột, CHECK 65 → 67, FK 53 → 55, UNIQUE 16 → 17), migration 005 (3 dòng quyền, ma trận 57 dòng). Cột `SnapshotDate` (ngày chốt đã tính) thêm ngoài danh sách cột của 5.9, đã duyệt (Q-028).

## 5. Quyền và phạm vi nhà máy
`purchase-request.view` (ADMIN, PLANNER), `.create`, `.status`, `.export` (PLANNER sau bước 5a; ADMIN chỉ `.view`). F08b (Q-028, 27/10/2026): `purchase-need.view` (ADMIN, PLANNER), `purchase-need.edit` (chỉ PLANNER); FACTORY, VIEWER không có. Phạm vi `ALL` theo vai trò PLANNER.

## 6. Danh sách (GV-08)
Gợi ý (lọc nhà máy, mức; tìm NL); đề nghị (lọc trạng thái, nhà máy, ngày; tìm mã); danh sách cần mua (lọc trạng thái, nhà máy; tìm NL): phân trang Tất cả/50/20/10, sắp xếp.

## 7. Audit
Tạo (kèm mã), đổi trạng thái (cũ → mới, số PO), xuất; F08b (khóa `{"old":…,"new":…}` như F08, BR-53 không mở rộng): `purchase-need.add` (`old` null), `purchase-need.update` (thêm lại cặp đang CHỜ: cũ/mới của `snapshotDate`, `shortageKg`), `purchase-need.status` (`needStatus` cũ/mới).

## 8. Swagger
Các đường dẫn ở mục 3 (dự kiến).

## 9. Test phải có
Domain (đã có): `suggestPurchaseQty` (AC-08.01/.02: DOI 6,9 → 1.000 kg; 14,9 → 800; 15 → 800; 15,1 → 0), `purchaseRequestRules` (AC-08.05, AC-T29.03/.04). Thiếu: đề nghị SENT 500 kg giảm gợi ý 500 (AC-08.03), file xuất đọc lại đúng dòng và kg (AC-08.04). API: 401/403, 409 trạng thái cuối. CSDL: sinh mã không trùng khi hai request cùng lúc (`withRollback`).

## 10. Phụ thuộc
`import` (PO Pending), `position` (gợi ý, mức), `delivery-plan` (F08b nhận "thiếu nguồn" từ nút Đề xuất). Không import `repositories` của module khác.
