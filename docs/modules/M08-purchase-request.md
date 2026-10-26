# M08 — `purchase-request` (F08 Đề nghị mua, F08b Danh sách cần mua)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** F08 đã code ở bước 11 (26/10/2026; route đúng như mục 3, không đổi); F08b chưa. Nguồn: đặc tả 5.8, 5.9, 6.4. F08b (bước 15) cắt đầu tiên khi trễ; còn `PROPOSED`.

## 1. Story và AC
SUP-07 (F08, bước 11); SUP-10 (F08b, `PROPOSED`, bước 15). AC: `AC-SUP-07.1 → .4`, `AC-SUP-10.1 → .3`.

## 2. Flow
UF-08 (đề nghị mua). F08b: chưa có flow (chờ chốt).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Gợi ý `PROPOSED` (`GET /purchase-requests/suggestions`) | snapshotDate, factoryId, level, search | Dùng kết quả `position`; `suggestPurchaseQty` BR-25, BR-25a; trừ đề nghị SENT đang có | 200 + meta (gợi ý > 0, kèm mức, DOI, tiêu hao/ngày, PO đang về, đang SENT); 403 |
| Tạo `PROPOSED` (`POST /purchase-requests`) | Các dòng: factoryId, materialId, supplierId, kg > 0, needDate ≥ ngày tạo | NCC điền sẵn = NCC của dòng PO Pending gần nhất; mã tự sinh duy nhất (khóa); trạng thái SENT; một dòng lỗi → không ghi dòng nào | 201 + mã; 400; 403; 409 trùng mã |
| Danh sách `PROPOSED` (`GET /purchase-requests`) | page, pageSize, sort, trạng thái, factoryId, khoảng ngày, search (mã) | `usp_PurchaseRequest_List` | 200 + meta; 403 |
| Đổi trạng thái `PROPOSED` (`PUT /purchase-requests/:id/status`) | status, poNumber | BR-27a, đặc tả 6.4: MATCHED bắt buộc số PO; EXPIRED, CANCELLED đổi tay; trạng thái cuối bất biến | 200; 400 thiếu số PO; 409 từ trạng thái cuối; 404; 403 |
| Xuất Excel `PROPOSED` (`POST /purchase-requests/export`) | ids | `usp_PurchaseRequest_GetForExport`; file: mã, NM, NL, NCC, kg, ngày cần (xlsx ở ứng dụng) | 200 file; 400; 403 |
| Danh sách cần mua, F08b `PROPOSED` (`/purchase-needs`: `GET`, `POST` thêm, `PUT /:id/status`) | factoryId, materialId, lượng thiếu, status | Mỗi cặp một dòng CHỜ (cập nhật lượng khi thêm lại); CHỜ → ĐÃ CHUYỂN hoặc BỎ | 200/201; 400; 403; 404 |

## 4. SP và migration
F08 (đã soạn, chờ chủ dự án chạy): `usp_PurchaseRequest_List`, `_Create` (TVP `dbo.PurchaseRequestLineList`, sinh mã dưới khóa dải), `_ChangeStatus`, `_GetForExport`. Không đổi schema. F08b chưa có: `usp_PurchaseNeed_List`, `_Upsert` (`UPDLOCK, HOLDLOCK`), `_ChangeStatus` và **bảng mới** (migration, ERD, `baseline.json`, qua skill `change-database`, chỉ khi chủ dự án chốt F08b).

## 5. Quyền và phạm vi nhà máy
`purchase-request.view` (ADMIN, PLANNER), `.create`, `.status`, `.export` (PLANNER sau bước 5a; ADMIN chỉ `.view`). F08b: `purchase-need.view`, `purchase-need.edit` `PROPOSED`. Phạm vi `ALL` theo vai trò PLANNER.

## 6. Danh sách (GV-08)
Gợi ý (lọc nhà máy, mức; tìm NL); đề nghị (lọc trạng thái, nhà máy, ngày; tìm mã); danh sách cần mua (lọc trạng thái, nhà máy; tìm NL): phân trang Tất cả/50/20/10, sắp xếp.

## 7. Audit
Tạo (kèm mã), đổi trạng thái (cũ → mới, số PO), xuất; F08b thêm, bỏ dòng.

## 8. Swagger
Các đường dẫn ở mục 3 (dự kiến).

## 9. Test phải có
Domain (đã có): `suggestPurchaseQty` (AC-08.01/.02: DOI 6,9 → 1.000 kg; 14,9 → 800; 15 → 800; 15,1 → 0), `purchaseRequestRules` (AC-08.05, AC-T29.03/.04). Thiếu: đề nghị SENT 500 kg giảm gợi ý 500 (AC-08.03), file xuất đọc lại đúng dòng và kg (AC-08.04). API: 401/403, 409 trạng thái cuối. CSDL: sinh mã không trùng khi hai request cùng lúc (`withRollback`).

## 10. Phụ thuộc
`import` (PO Pending), `position` (gợi ý, mức), `delivery-plan` (F08b nhận "thiếu nguồn" từ nút Đề xuất). Không import `repositories` của module khác.
