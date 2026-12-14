# M14 — `transfer-request` (F09 Đề nghị điều chuyển)

Gói module v1.2 (19/11/2026: thêm "Chuyển hàng", US-SUP-15, **chủ dự án duyệt 19/11/2026**; SP xong (PR #180), API xong (PR #181), giao diện xong (bước 4), chờ kiểm trên production). Bản v1.1 (18/11/2026: thêm "Đồng ý tạo TO", US-SUP-14, **chủ dự án duyệt 18/11/2026**; phần còn lại giữ nguyên bản v1.0 ngày 16/11/2026). **Chủ dự án duyệt nội dung nghiệp vụ ngày 16/11/2026** (chọn trực tiếp bốn điểm: nhà máy cho giữ trên Cảnh báo; thời gian vận chuyển một số chung; PLANNER tạo; đề nghị đang gửi trừ vào gợi ý mua). **Trạng thái (17/11/2026): CSDL xong và đã chạy (TR-DB, #149); API xong (TR-API: module `server/src/modules/transfer-request/`, sáu đường dẫn mục 3, BR-62 ở `position/domain/suggestPurchaseQty.ts`, cấu hình `transferLeadDays`); giao diện xong (TR-UI, 17/11/2026; còn kiểm trên production sau deploy).** Chức năng bổ sung ngoài đặc tả 1.3 (đặc tả mục 5.10). Kế hoạch và thiết kế chi tiết: `docs/plans/TASK-TR-plan.md`.

## 1. Story và AC
SUP-13. AC: `AC-SUP-13.1 → .11`. Quy tắc: BR-60 → BR-66 (BR-62 sửa BR-25a của M08).

**Bổ sung bản 1.1 (chủ dự án duyệt 18/11/2026):** SUP-14 "Đồng ý tạo TO". AC: `AC-SUP-14.1 → .30`. Quy tắc: BR-67 → BR-70; sửa BR-25a (Q-110); ghi chú sửa ở BR-34, BR-60, BR-61, BR-62, BR-63, BR-65, BR-66. Câu hỏi: Q-100, Q-107 → Q-118 đã chốt; Q-119 còn mở, không chặn.

**Bổ sung bản 1.2 (chủ dự án duyệt 19/11/2026):** SUP-15 "Chuyển hàng". AC: `AC-SUP-15.1 → .25`. Quy tắc: BR-71 → BR-73; ghi chú sửa ở BR-60, BR-61, BR-63. Câu hỏi: Q-120 → Q-123 đã chốt.

**Bổ sung 14/12/2026 (chủ dự án duyệt 14/12/2026; đã code cùng ngày, chờ kiểm trên production):** bước xem lại của "Chuyển hàng" hiện tồn và số ngày của hai kho trước và sau khi chuyển (`GET /transfer-requests/manual-preview`, chỉ đọc, quyền như `manual-options`). AC: `AC-SUP-15.30 → .37`. Quy tắc: BR-83.

## 2. Flow
UF-17 (`docs/flows/USER-FLOWS.md` mục 12); TO thật đi tiếp UF-05.

**Bổ sung bản 1.1:** UF-18 (`docs/flows/USER-FLOWS.md` mục 13).

**Bổ sung bản 1.2:** UF-19 (`docs/flows/USER-FLOWS.md` mục 14), đi tiếp UF-18 sau khi tạo đề nghị SENT.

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

**Bổ sung bản 1.1 (API đã code ở bước T3, chưa có giao diện):**

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Đồng ý (`POST /transfer-requests/:id/approve`) | `plannedShipDate` (YYYY-MM-DD) | Guard `transfer-request.status`, phạm vi ALL; domain kiểm ngày (G9) và trạng thái; `_BeginApprove` khóa dòng, lưu ngày, ghi nhật ký, commit; gọi ERP **ngoài transaction**; kiểm phản hồi; `_ConfirmErpTransfer` hoặc `_LogErpFailure` | 200 đề nghị MATCHED, số TO, `idempotentReplay`; 400; 401; 403; 404; 409 (không còn SENT, kèm số TO nếu có); 424 (`ERP_NOT_CONFIGURED`, `ERP_UNREACHABLE`, `ERP_TIMEOUT`, `ERP_AUTH_REJECTED`, `ERP_GATEWAY_AUTH_REJECTED`, `ERP_BAD_RESPONSE`, `ERP_REJECTED`) |
| Dòng thời gian (`GET /transfer-requests/:id/timeline`) | id | Guard `transfer-request.view`, phạm vi BR-66; `_GetTimeline` trả dữ liệu thô; domain dựng sáu bước, lọc trường cho phép | 200 danh sách bước; 401; 403; 404 |
| Đổi trạng thái (`PUT /transfer-requests/:id/status`, sửa) | như cũ | Đích CANCELLED hoặc EXPIRED và `PlannedShipDate` đã có: tra ERP trước (Q-108); chưa cấu hình nguồn ghi thì 424 `ERP_NOT_CONFIGURED`, giữ SENT, vì không biết ERP đã có TO hay chưa (AC-SUP-14.14, chủ dự án chốt 18/11/2026); đề nghị chưa từng gửi ERP đổi như cũ | như cũ, thêm 409 kèm số TO ở `details`; 424 |
| Danh sách (`GET /transfer-requests`, sửa) | như cũ | Trả thêm `plannedShipDate`, `defaultPlannedShipDate` (dòng SENT, Q-117 e, để giao diện không tính lại) mỗi dòng và `meta.erpWriteConfigured` (chỉ đúng/sai, không lộ địa chỉ) | như cũ |
| Gợi ý mua (`GET /purchase-requests/suggestions` của M08, sửa) | như cũ | `suggestPurchaseQty` trừ thêm TO Created có ngày xuất dự kiến và hàng đang đi đường đến cặp (BR-25a sửa bởi Q-110); nguồn điều chuyển (BR-61) đổi theo | như cũ, thêm hai trường `plannedTransferInKg`, `inTransitKg` |

Ghi chú T3: tập 1 của `usp_Position_LoadSnapshot` không có `TransferLeadDays` nên repository vị thế đọc thêm `usp_Config_Get`, chỉ khi tập 17 có dòng. Cảnh báo tự xuất, tự nhận của ERP (`autoIssue`) chỉ trả loại đã phân loại, không trả nguyên văn vì có số tồn của nhà máy (Q-114, BR-66).

**Bổ sung bản 1.2 (API đã code ở bước 3, chưa có giao diện):**

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Dữ liệu hộp Chuyển hàng (`GET /transfer-requests/manual-options`) | `factoryId` (nhà máy đang xem), `materialId` | Guard `transfer-request.create`, phạm vi ALL; dùng lại `LoadPositionRowsService` và `usp_TransferRequest_LoadSuggestionData` ở ngày chốt mới nhất; domain tính trần (BR-72), dư, mức giữ | 200: ngày chốt, ngày cần mặc định, dòng nhà máy đang xem và các nhà máy còn lại (mã, tên, mức, tồn khả dụng, SENT đi, TO Created đi, trần, dư, mức giữ); 400; 401; 403; 404 cặp không theo dõi |
| Xem trước (`GET /transfer-requests/manual-preview`, BR-83) | `factoryId`, `partnerFactoryId`, `direction`, `materialId`, `requestedQtyKg` | Guard `transfer-request.create`, phạm vi ALL; cùng dữ liệu với `manual-options`; kiểm trần BR-72; domain `manualPreview.ts` dùng `remainingAfterKg` (kho cho) và `stockDays` (số ngày, ngày hết hàng, mức). Không ghi, không nhật ký, không giữ chỗ | 200: kho cho, kho nhận, mỗi kho có hiện tại (null nếu chưa có số tồn) và sau khi chuyển; kho cho thêm SENT đi, TO Created đi, tổng đã hứa; 400 (dữ liệu sai; vượt trần kèm `maxKg`); 401; 403; 404 |
| Tạo (`POST /transfer-requests/manual`) | `factoryId`, `partnerFactoryId`, `direction` (`OUT`, `IN`), `materialId`, `requestedQtyKg`, `needByDate` tùy chọn, `confirmBelowWarning` tùy chọn | Thứ tự kiểm: quyền, phạm vi, dữ liệu vào, cặp đang xem, nhà máy còn lại, trần, xác nhận dưới mức Cảnh báo; server suy ra nhà máy cho và nhận từ `direction`; `usp_TransferRequest_Create` ghi trong transaction | 201 đề nghị SENT; 400 (vượt trần kèm kg tối đa; thiếu xác nhận: `details` có trường `confirmBelowWarning` và các số); 401; 403; 404; 409 số liệu vừa đổi (Q-120) |

Luồng "Tạo TO" (`POST /transfer-requests`) giữ nguyên trần BR-60 và thông báo, chỉ thêm truyền tổng SENT đi đã kiểm cho SP (Q-120), lệch thì 409. Vượt trần trả số tối đa ở `details` trường `maxKg`. Luồng Chuyển hàng luôn truyền ngữ cảnh nhật ký, cờ `belowWarningConfirmed` cho biết có xác nhận dưới mức Cảnh báo hay không. Danh sách nhà máy không phân trang vì mỗi nhà máy một dòng, như đề xuất nguồn. Lỗi vẫn theo gói `{ code, message, details }`, không thêm mã lỗi HTTP mới.

## 4. SP và migration
Migration 009 (`database/migrations/009_transfer_request.sql`, soạn ở task TR-DB 16/11/2026; chủ dự án duyệt từng lệnh trước khi chạy, hướng dẫn ở `docs/operations/local-development.md` mục 24): bảng `fact_Transfer_Request` (đủ 6 loại ràng buộc: PK, FK nhà máy cho, nhà máy nhận, nguyên liệu, người tạo; UNIQUE mã; CHECK kg > 0, trạng thái, hai nhà máy khác nhau, MATCHED phải có số TO, ngày cần ≥ ngày tạo; DEFAULT trạng thái, thời điểm tạo); cột `cfg_System.TransferLeadDays` (DEFAULT 2, CHECK 0 → 30); 4 mã quyền và gán cho vai trò. SP mới (mỗi SP một file trong `database/procedures/transfer-request/`, có TRY…CATCH…THROW, chỉ trả dữ liệu thô): `usp_TransferRequest_LoadSuggestionData` (3 tập: `Pairs` = cặp theo dõi + tồn ngày chốt, `SentOut`, `SentIn` = tổng SENT đi, đến theo nhà máy; **vị thế** của từng nhà máy lấy bằng `usp_Position_LoadSnapshot` với `@MaterialID` và mọi nhà máy, rồi `buildPosition`, để chỉ có một nơi chọn dòng dữ liệu vị thế), `_Create` (một đề nghị, tham số đơn, không dùng TVP), `_List` (có `@FactoryID` = bên cho HOẶC bên nhận cho chi tiết cặp), `_ListMatchCandidates`, `_ChangeStatus` (tham số `@TransferNumber`), `_GetForExport`. SP sửa (chỉ THÊM ở cuối): `usp_Position_LoadSnapshot` trả thêm tập 16 `TransferInbound` (tổng SENT đến từng cặp, BR-62; nơi cấp dữ liệu cho gợi ý mua ở tab Gợi ý, Danh sách cần mua và cờ liên quan), `usp_Config_Get` thêm cột cuối `TransferLeadDays`, `usp_Config_Update` thêm tham số tùy chọn `@TransferLeadDays` (NULL = giữ nguyên). Cập nhật `database/schema/PremixTrack_V3_Schema.sql`, ERD và `database/baseline.json` (G2).

**Bổ sung bản 1.1 (SP dự kiến, chưa viết):** migration 010 `database/migrations/010_transfer_request_erp.sql`: cột `fact_Transfer_Request.PlannedShipDate DATE NULL`; `CK_Batch_Type` thêm `ERP_API`. SP mới: `usp_TransferRequest_BeginApprove`, `_ConfirmErpTransfer`, `_LogErpFailure`, `_GetTimeline`. SP sửa: `usp_TransferRequest_List` (thêm cột), `usp_Position_LoadSnapshot` (chỉ thêm tập 17 `PlannedTransfers` ở cuối, dữ liệu thô), `usp_Import_ListBatches` và `usp_Import_ListIssues` (ẩn `ERP_API`, Q-118). Chi tiết: `docs/plans/TASK-tao-to-plan.md`.

**Bổ sung bản 1.2 (Q-120 phương án (a), chủ dự án duyệt 19/11/2026):** **không có migration**, không thêm bảng, cột, ràng buộc, chỉ mục hay mã quyền; **không có SP mới**. Sửa một SP: `usp_TransferRequest_Create` thêm hai tham số tùy chọn ở cuối, `@ExpectedSentOutKg DECIMAL(18,0) = NULL` (tổng SENT đi từ cặp mà service đã dùng để tính trần; SP đọc lại tổng thô dưới `UPDLOCK, HOLDLOCK` trên `IX_TrReq_From`, lệch thì `THROW 50409`) và `@AuditContext NVARCHAR(400) = NULL` (JSON do service dựng, ghi vào `Detail` của nhật ký trong cùng transaction). SP chỉ so sánh tổng thô, không tính trần hay mức giữ (G3). Thứ tự triển khai: chủ dự án chạy `CREATE OR ALTER` của SP này trước, rồi mới deploy server; server cũ vẫn chạy được với SP mới.

## 5. Quyền và phạm vi nhà máy
`transfer-request.view` (4 vai trò), `.create`, `.status`, `.export` (ADMIN, PLANNER). Đề xuất nguồn, tạo, đổi trạng thái, xuất: thêm điều kiện phạm vi ALL (đề xuất lộ tồn của nhà máy khác). Xem: ASSIGNED chỉ thấy đề nghị có bên cho hoặc bên nhận thuộc nhà máy gán (BR-66).

**Bổ sung bản 1.1:** không thêm mã quyền. Đồng ý, Hủy: `transfer-request.status` + phạm vi ALL (BR-67). Tạo từ chi tiết cặp: `transfer-request.create` + phạm vi ALL. Dòng thời gian: `transfer-request.view` theo phạm vi BR-66 (Q-114).

**Bổ sung bản 1.2:** không thêm mã quyền. Cả hai đường dẫn "Chuyển hàng": `transfer-request.create` + phạm vi ALL, vì trả số tồn của nhà máy khác (BR-66, BR-71).

## 6. Danh sách (GV-08)
Hai mục ở chi tiết cặp đóng mặc định sau nút đếm số "Nguồn điều chuyển (n)", "Đề nghị điều chuyển (n)" (aria-expanded; chủ dự án chốt 17/11/2026 để giữ AC-POS-01.29, AC-POS-01.33); mục "đang gửi" tự mở sau khi tạo. Tab "Đề nghị điều chuyển": phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc (trạng thái, nhà máy cho, nhà máy nhận), tìm (mã, mã nguyên liệu), ở cả API (SP) lẫn giao diện.

**Bổ sung bản 1.1:** tab "Đề nghị điều chuyển" thêm cột Số TO, Ngày xuất dự kiến; dòng SENT có Hủy, Đồng ý; phân trang, sắp xếp, lọc, tìm giữ nguyên chuẩn GV-08. Dòng thời gian mở trong hộp chi tiết của từng đề nghị, không thêm danh sách phải phân trang. Sau khi tạo từ chi tiết cặp, chuyển sang tab này thay cho việc tự mở mục "đang gửi" (AC-SUP-14.1).

**Kết quả T4 (giao diện, 18/11/2026):** nhãn nút ở mục nguồn đổi thành "Tạo TO", không thêm hàng. Số TO và ngày xuất dự kiến chung một cột hai dòng, sắp xếp được theo từng trường. Khớp TO, Hết hạn ở menu phụ của dòng (Q-113). Hộp Đồng ý **không hiện ngày nhận dự kiến cụ thể** vì API chưa trả trường này và giao diện không được tính `ngày xuất + TransferLeadDays` (G3); hộp chỉ ghi chú ngày nhận do server tính khi gửi ERP.

**Bổ sung bản 1.2:** không thêm danh sách mới. Đề nghị tạo bằng "Chuyển hàng" hiện ở tab "Đề nghị điều chuyển" như đề nghị khác. Nút đặt trên hàng đã có của chi tiết cặp để không tăng chiều cao khung (AC-SUP-15.23).

**Kết quả bước 4 (giao diện, 19/11/2026):** nút ở cuối hàng nút điều chuyển; không có hàng đó thì nút nằm trong dòng chữ mục rỗng. Dưới 640 px hàng đã kín chỗ nên nhãn nút xuống hai dòng, nhãn "Phiếu nhận (n)" rút thành "Phiếu (n)" khi có nút, dòng chữ mục rỗng dùng nhãn ngắn; tên đầy đủ vẫn là nhãn cho trình đọc màn hình. Hộp thoại ba bước: nhập, xem lại, cảnh báo. Bước cảnh báo chỉ mở khi server trả 400 có `confirmBelowWarning`; số liệu đọc từ `details`, giao diện không tính (G3).

## 7. Audit
Tạo đề nghị, đổi trạng thái (giá trị cũ và mới), sửa `TransferLeadDays`. Xem và xuất: không.

**Bổ sung bản 1.1:** dùng lại `sys_Audit_Log` (`EntityType = fact_Transfer_Request`, `EntityKey` = id đề nghị), không thêm bảng. Hành động mới: `transfer-request.approve`, `transfer-request.erp-send`, `transfer-request.erp-result` (SUCCESS hoặc FAILURE). `Detail` là JSON ≤ 1000 ký tự theo BR-53: ngày xuất dự kiến, số TO, mã lỗi, `idempotentReplay`; không ghi URL, khóa, thân phản hồi ERP.

**Bổ sung bản 1.2:** dùng lại hành động `transfer-request.create`. `Detail` thêm khối ngữ cảnh của luồng "Chuyển hàng": chiều, nhà máy đang xem, trần, mức giữ, còn lại, đã xác nhận dưới mức Cảnh báo hay chưa (BR-73). Lần bị từ chối 400 không ghi nhật ký.

## 8. Swagger
Sáu đường dẫn mới ở mục 3, có Bearer, mô tả mã lỗi.

**Bổ sung bản 1.1:** hai đường dẫn mới `POST /transfer-requests/:id/approve`, `GET /transfer-requests/:id/timeline`, có Bearer, mô tả đủ mã lỗi kể cả 424.

**Bổ sung bản 1.2:** hai đường dẫn mới `GET /transfer-requests/manual-options`, `POST /transfer-requests/manual`, có Bearer, mô tả đủ 400, 401, 403, 404, 409.

## 9. Test phải có
Domain (đáp án tính tay, G4): `transferSuggestion` (dư, thiếu, min, NO_DEMAND, nhiều nguồn, đề nghị SENT đi và đến), chuyển trạng thái, sinh mã, lọc ứng viên khớp; gợi ý mua sau BR-62. SQL tĩnh: SP không có công thức nghiệp vụ, chỉ `THROW 504xx`. API e2e: tên ca chứa `AC-SUP-13.n`, đủ 401 / 403 / 400 / 409 và phạm vi FACTORY. CSDL (`test:db`, trong transaction rồi hoàn tác, G8): ràng buộc bảng mới, SP. Giao diện: test quét mã nguồn và đo trình duyệt.

**Bổ sung bản 1.1:** tên ca chứa `AC-SUP-14.n`. Domain (G4, đáp án tính tay ở AC-SUP-14.16 → .19, .30): luồng TO Created trong `projectStock`, `tier1Arrivals`, dư và gợi ý mua. Hợp đồng ERP: giả lập 201, 200 replay, 400, 401, 404, 409, quá giờ, phản hồi sai. API e2e: 401, 403, 400, 404, 409, 424, phạm vi ASSIGNED, hai yêu cầu song song. CSDL (`test:db`, trong transaction rồi hoàn tác, G8): `_BeginApprove`, `_ConfirmErpTransfer`, ghi đè bởi file. Giao diện: đo AC-POS-01.29, .33 ở VI và EN. MOCK_SV: `npm run erp-test`.

**Bổ sung bản 1.2:** tên ca chứa `AC-SUP-15.n`. Domain (G4, đáp án tính tay ở AC-SUP-15.3, .7, .10, .17): trần, còn lại, mức giữ. API e2e: 401, 403, 400, 404, 409, phạm vi ASSIGNED, hai chiều, cờ xác nhận. CSDL (`test:db`, trong transaction rồi hoàn tác, G8; chủ dự án duyệt lệnh chạy): kiểm giữ chỗ, gọi SP kiểu cũ. Giao diện: test quét mã nguồn và đo trình duyệt ở 375, 768, 1280, 1536 px, VI và EN, sáng và tối.

## 10. Phụ thuộc
`position` (dữ liệu vị thế và hàm domain tồn khả dụng, tiêu hao, ngưỡng: dùng lại, không viết lại, G3), `purchase-request` (BR-25a, mẫu mã và trạng thái), `transfer` (TO thật để khớp), `master-data` (cấu hình), `auth`. Điều kiện "Sẵn sàng code": Q-079, Q-080 không chặn (đã có mặc định an toàn); migration 009 cần chủ dự án duyệt và chạy trước task API.

**Bổ sung bản 1.1:** thêm phụ thuộc MOCK_SV (hợp đồng API ghi, kho riêng), cấu hình nguồn ERP (`server/src/config/configuration.ts`), `import` (lần ghi `sys_Import_Batch`, `usp_Import_Transfer`), `position` (tập 17, dự phóng). **Sẵn sàng code: ĐẠT về tài liệu** (chủ dự án duyệt AC-SUP-14.n và Gói module này ngày 18/11/2026; các câu hỏi chặn đã chốt; Q-119 không chặn). Migration 010 do chủ dự án chạy trước task API.

**Bổ sung bản 1.2:** không thêm phụ thuộc module. **Sẵn sàng code: ĐẠT về tài liệu** (chủ dự án duyệt AC-SUP-15.n, Gói module này và chốt Q-120 → Q-123 ngày 19/11/2026). Thứ tự làm, mỗi bước một PR: sửa SP và test (chủ dự án tự chạy SQL và `test:db`), API và domain, giao diện.
