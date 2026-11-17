# M14 — `transfer-request` (F09 Đề nghị điều chuyển)

Gói module v1.0 (16/11/2026). **Chủ dự án duyệt nội dung nghiệp vụ ngày 16/11/2026** (chọn trực tiếp bốn điểm: nhà máy cho giữ trên Cảnh báo; thời gian vận chuyển một số chung; PLANNER tạo; đề nghị đang gửi trừ vào gợi ý mua). **Trạng thái (17/11/2026): CSDL xong và đã chạy (TR-DB, #149); API xong (TR-API: module `server/src/modules/transfer-request/`, sáu đường dẫn mục 3, BR-62 ở `position/domain/suggestPurchaseQty.ts`, cấu hình `transferLeadDays`); giao diện xong (TR-UI, 17/11/2026; còn kiểm trên production sau deploy).** Chức năng bổ sung ngoài đặc tả 1.3 (đặc tả mục 5.10). Kế hoạch và thiết kế chi tiết: `docs/plans/TASK-TR-plan.md`.

## 1. Story và AC
SUP-13. AC: `AC-SUP-13.1 → .11`. Quy tắc: BR-60 → BR-66 (BR-62 sửa BR-25a của M08).

## 2. Flow
UF-17 (`docs/flows/USER-FLOWS.md` mục 12); TO thật đi tiếp UF-05.

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Đề xuất nguồn (`GET /transfer-requests/suggestions`) | `factoryId`, `materialId` của cặp nhận; `snapshotDate` tùy chọn | SP trả dữ liệu thô của nguyên liệu ở mọi nhà máy tại ngày chốt + đề nghị SENT; `domain/transferSuggestion.ts` tính dư (BR-60), thiếu (BR-61), đề xuất | 200 danh sách dòng (nhà máy cho, dư, đề xuất); 400; 401; 403 (thiếu `transfer-request.create` hoặc phạm vi không ALL); 404 cặp không theo dõi |
| Danh sách (`GET /transfer-requests`) | page, pageSize (all/50/20/10), sort, order, search (mã, mã NL), trạng thái, nhà máy cho, nhà máy nhận, `materialId` + `factoryId` (cho chi tiết cặp) | `usp_TransferRequest_List`; lọc phạm vi nhà máy ở SP (bên cho hoặc bên nhận) | 200 + meta; 400; 401; 403 |
| Tạo (`POST /transfer-requests`) | nhà máy cho, nhà máy nhận, nguyên liệu, kg, ngày cần | Service tải dữ liệu thô, domain tính lại dư và kiểm (BR-60, BR-63, BR-64), sinh mã; `usp_TransferRequest_Create` ghi trong transaction, ghi nhật ký | 201 đề nghị SENT; 400 (kèm kg tối đa); 401; 403; 404 |
| Ứng viên khớp (`GET /transfer-requests/:id/match-candidates`) | id | `usp_TransferRequest_ListMatchCandidates` trả dòng TO thô; domain lọc theo BR-65 | 200; 403; 404 |
| Đổi trạng thái (`PUT /transfer-requests/:id/status`) | trạng thái đích, số TO khi MATCHED | domain kiểm chuyển trạng thái (BR-63, BR-65); `usp_TransferRequest_ChangeStatus`, ghi nhật ký cũ và mới | 200; 400; 403; 404; 409 |
| Xuất Excel (`POST /transfer-requests/export`) | danh sách id | `usp_TransferRequest_GetForExport`; dựng file ở server theo mẫu `export-purchase-requests.service.ts` (ô số, ô ngày, chống công thức) | 200 file `.xlsx`; 400; 403 |
| Cấu hình (`PUT /system-config`, đã có) | thêm `transferLeadDays` 0 → 30 | SP cấu hình hiện có thêm cột | 200; 400; 403 |

Sửa ở module khác: M08 (gợi ý mua trừ đề nghị điều chuyển SENT, BR-62: SP đọc dữ liệu gợi ý trả thêm tổng thô, domain trừ); M04 (chi tiết cặp thêm hai mục, dữ liệu qua API của M14); M10 (màn Điều chuyển thêm tab).

## 4. SP và migration
Migration 009 (`database/migrations/009_transfer_request.sql`, soạn ở task TR-DB 16/11/2026; chủ dự án duyệt từng lệnh trước khi chạy, hướng dẫn ở `docs/operations/local-development.md` mục 24): bảng `fact_Transfer_Request` (đủ 6 loại ràng buộc: PK, FK nhà máy cho, nhà máy nhận, nguyên liệu, người tạo; UNIQUE mã; CHECK kg > 0, trạng thái, hai nhà máy khác nhau, MATCHED phải có số TO, ngày cần ≥ ngày tạo; DEFAULT trạng thái, thời điểm tạo); cột `cfg_System.TransferLeadDays` (DEFAULT 2, CHECK 0 → 30); 4 mã quyền và gán cho vai trò. SP mới (mỗi SP một file trong `database/procedures/transfer-request/`, có TRY…CATCH…THROW, chỉ trả dữ liệu thô): `usp_TransferRequest_LoadSuggestionData` (3 tập: `Pairs` = cặp theo dõi + tồn ngày chốt, `SentOut`, `SentIn` = tổng SENT đi, đến theo nhà máy; **vị thế** của từng nhà máy lấy bằng `usp_Position_LoadSnapshot` với `@MaterialID` và mọi nhà máy, rồi `buildPosition`, để chỉ có một nơi chọn dòng dữ liệu vị thế), `_Create` (một đề nghị, tham số đơn, không dùng TVP), `_List` (có `@FactoryID` = bên cho HOẶC bên nhận cho chi tiết cặp), `_ListMatchCandidates`, `_ChangeStatus` (tham số `@TransferNumber`), `_GetForExport`. SP sửa (chỉ THÊM ở cuối): `usp_Position_LoadSnapshot` trả thêm tập 16 `TransferInbound` (tổng SENT đến từng cặp, BR-62; nơi cấp dữ liệu cho gợi ý mua ở tab Gợi ý, Danh sách cần mua và cờ liên quan), `usp_Config_Get` thêm cột cuối `TransferLeadDays`, `usp_Config_Update` thêm tham số tùy chọn `@TransferLeadDays` (NULL = giữ nguyên). Cập nhật `database/schema/PremixTrack_V3_Schema.sql`, ERD và `database/baseline.json` (G2).

## 5. Quyền và phạm vi nhà máy
`transfer-request.view` (4 vai trò), `.create`, `.status`, `.export` (ADMIN, PLANNER). Đề xuất nguồn, tạo, đổi trạng thái, xuất: thêm điều kiện phạm vi ALL (đề xuất lộ tồn của nhà máy khác). Xem: ASSIGNED chỉ thấy đề nghị có bên cho hoặc bên nhận thuộc nhà máy gán (BR-66).

## 6. Danh sách (GV-08)
Hai mục ở chi tiết cặp đóng mặc định sau nút đếm số "Nguồn điều chuyển (n)", "Đề nghị điều chuyển (n)" (aria-expanded; chủ dự án chốt 17/11/2026 để giữ AC-POS-01.29, AC-POS-01.33); mục "đang gửi" tự mở sau khi tạo. Tab "Đề nghị điều chuyển": phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc (trạng thái, nhà máy cho, nhà máy nhận), tìm (mã, mã nguyên liệu), ở cả API (SP) lẫn giao diện.

## 7. Audit
Tạo đề nghị, đổi trạng thái (giá trị cũ và mới), sửa `TransferLeadDays`. Xem và xuất: không.

## 8. Swagger
Sáu đường dẫn mới ở mục 3, có Bearer, mô tả mã lỗi.

## 9. Test phải có
Domain (đáp án tính tay, G4): `transferSuggestion` (dư, thiếu, min, NO_DEMAND, nhiều nguồn, đề nghị SENT đi và đến), chuyển trạng thái, sinh mã, lọc ứng viên khớp; gợi ý mua sau BR-62. SQL tĩnh: SP không có công thức nghiệp vụ, chỉ `THROW 504xx`. API e2e: tên ca chứa `AC-SUP-13.n`, đủ 401 / 403 / 400 / 409 và phạm vi FACTORY. CSDL (`test:db`, trong transaction rồi hoàn tác, G8): ràng buộc bảng mới, SP. Giao diện: test quét mã nguồn và đo trình duyệt.

## 10. Phụ thuộc
`position` (dữ liệu vị thế và hàm domain tồn khả dụng, tiêu hao, ngưỡng: dùng lại, không viết lại, G3), `purchase-request` (BR-25a, mẫu mã và trạng thái), `transfer` (TO thật để khớp), `master-data` (cấu hình), `auth`. Điều kiện "Sẵn sàng code": Q-079, Q-080 không chặn (đã có mặc định an toàn); migration 009 cần chủ dự án duyệt và chạy trước task API.
