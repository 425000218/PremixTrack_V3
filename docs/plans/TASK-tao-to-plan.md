# TASK-tao-to — Đồng ý đề nghị điều chuyển để tạo TO trên ERP giả lập (F09, US-SUP-14)

Lập ngày 18/11/2026. **Tài liệu đặc tả, chưa code.** Chủ dự án duyệt 18/11/2026: thiết kế, `AC-SUP-14.1 → .30` và Gói module M14 bản 1.1. Quy tắc: BR-67 → BR-70. Flow: UF-18. Lịch do chủ dự án duyệt: đóng băng code 27/11/2026, nghiệm thu 28/11, nộp 29/11.

## 1. Phạm vi

**Làm:** nút "Tạo TO" ở chi tiết cặp; Hủy và Đồng ý trên dòng SENT; V3 gọi API ghi của MOCK_SV; đồng bộ số TO về V3 ngay; dự phóng theo ngày xuất dự kiến; dòng thời gian của đề nghị.

**Không làm:** kết nối D365 thật; outbox và tự gửi lại (Q-100); gom chuyến, JRP, chia lượng tối ưu giữa nhiều nguồn (đặc tả 2.3); tạo PO từ đề nghị mua; thêm mã quyền; thêm bảng nhật ký.

## 2. Luồng kỹ thuật của thao tác Đồng ý

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant A as API V3
  participant S as SQL Server
  participant E as MOCK_SV
  U->>A: POST approve (plannedShipDate)
  A->>S: usp_TransferRequest_BeginApprove (khóa dòng, kiểm SENT, ghi nhật ký, COMMIT)
  A->>E: POST transfer-orders (requestCode), ngoài transaction
  alt ERP trả 201 hoặc 200 replay, phản hồi đúng
    A->>S: usp_TransferRequest_ConfirmErpTransfer (một transaction)
    A-->>U: 200 MATCHED, số TO
  else ERP lỗi hoặc phản hồi sai
    A->>S: usp_TransferRequest_LogErpFailure
    A-->>U: 424, đề nghị vẫn SENT
  end
```

Không giữ transaction trong lúc chờ HTTP, vì một ERP chậm sẽ khóa dòng đề nghị tới hết `ERP_TIMEOUT_MS`. Tính đúng khi chạy song song dựa vào hai lớp: ERP chống trùng theo `requestCode`, và `_ConfirmErpTransfer` kiểm lại trạng thái dưới `UPDLOCK, HOLDLOCK`.

## 3. Mâu thuẫn và điểm phải chốt

| # | Mâu thuẫn | Nguồn | Xử lý đề xuất | Mã |
|---|---|---|---|---|
| 1 | Non-goal "Kết nối trực tiếp D365 (chỉ nạp file)" và mục giới hạn "dữ liệu vào chỉ qua file Excel" so với việc V3 ghi sang ERP | Đặc tả 2.3, mục giới hạn | Đã chốt: đích ghi là ERP giả lập MOCK_SV phục vụ demo, không phải D365 thật; đã thêm câu làm rõ vào đặc tả 2.3, 5.10 và mục giới hạn | Q-107 |
| 2 | Đặc tả 5.10 ghi "Đề nghị không làm đổi tồn, vị thế, dự phóng" | Đặc tả 5.10, BR-66 | Không mâu thuẫn với đề nghị SENT; TO thật có ngày xuất dự kiến mới vào dự phóng. Đã ghi chú ở BR-66 | BR-69 |
| 3 | BR-20 ghi "TO Created chỉ là kế hoạch, không tính" so với BR-69 tính TO Created vào dự phóng | BR-20, BR-34 | BR-20 giữ nguyên cho hàng đi đường; BR-34 thêm một luồng riêng | BR-69 |
| 4 | BR-65 "chỉ gợi ý, người dùng xác nhận" và UF-17 đi qua Excel, D365 so với luồng Đồng ý | BR-65, UF-17 | Đã chốt: hai đường cùng tồn tại; giữ khớp tay trong menu phụ | Q-113 |
| 5 | Quyết định ghi dòng SENT có Hủy và Đồng ý, F09 đang có thêm khớp TO, Hết hạn | AC-SUP-13.7, .8 | Đã chốt: giữ thao tác cũ ở menu phụ | Q-113 |
| 6 | M14 mục 6 ghi mục "đang gửi" tự mở sau khi tạo, quyết định mới là chuyển sang tab đề nghị | M14, AC-SUP-14.1 | Theo quyết định mới, đã ghi ở AC-SUP-14.1 | — |
| 7 | Nhãn "Tạo TO" chỉ tạo đề nghị, TO sinh ở bước Đồng ý | Quyết định 18/11 | Giữ nhãn đã duyệt; tiêu đề hộp vẫn là "Đề nghị điều chuyển" để người dùng hiểu bước này | — |
| 8 | BR-53 chỉ ADMIN xem nhật ký, dòng thời gian cho người có quyền xem đề nghị | BR-53 | Đã chốt: API chỉ trả trường cho phép | Q-114 |
| 9 | Gợi ý mua tăng lại khi TO đã xuất vì BR-25a không trừ hàng đi đường | BR-25a, BR-62 | Đã chốt: trừ hàng đang đi đường, sửa BR-25a, thêm AC-SUP-14.30 (mục 8a) | Q-110 |
| 10 | `docs/tien-do.md` còn ghi đóng băng 20/11, nộp 25/11; Q-100 ghi 25/11 | `docs/tien-do.md` | Phiên điều phối cập nhật lịch mới (PR này không sửa file tiến độ) | — |
| 11 | Dự phóng dùng `TransferLeadDays` hiện hành, ngày MOCK_SV tự nhận chốt lúc Đồng ý | Q-117 c, Q-112 | **Còn mở:** đề xuất giữ nguyên, chấp nhận lệch khi đổi cấu hình giữa chừng | Q-119 |

Q-107 → Q-118 đã chốt ngày 18/11/2026, không còn câu hỏi chặn. Q-119 còn mở và không chặn bước nào.

## 4. Thứ tự làm

| Bước | Việc | Kết quả kiểm | Dự kiến |
|---|---|---|---|
| T1 | **MOCK_SV** (kho riêng): nhận `plannedShipDate`, `plannedReceiveDate`, tự Shipped, tự Received | `npm run erp-test`, AC-SUP-14.27 | 19–20/11 |
| T2 | **Migration 010 và SP**: soạn, chủ dự án tự chạy | Test tĩnh SQL, `test:db`, AC-SUP-14.29 | 20–21/11 |
| T3 | **API**: domain, gateway ERP, service, controller | Unit, e2e, AC-SUP-14.2 → .24, .30 | 22–24/11 |
| T4 | **Giao diện**: Tạo TO, Hủy, Đồng ý, dòng thời gian | Đo trình duyệt, AC-SUP-14.1, .3, .25, .26, .28 | 24–26/11 |
| T5 | Chạy đầu cuối trên production, sửa lỗi | Kịch bản demo mục 11 | 26/11 |

Mỗi bước một nhánh, một PR. Nếu tới 25/11 T3 chưa xong thì giữ T1, T2 và không mở giao diện, vì `ERP_WRITE_SOURCE` trống sẽ khóa tính năng.

## 5. Hợp đồng MOCK_SV (T1)

Đọc từ `src/erpWrite.js` bản `86516e2`; task này không sửa MOCK_SV.

- **Đã có:** `POST /api/erp/v1/transfer-orders` với `{ requestCode, from, to, lines:[{itemCode, qty}], date?, carrier?, truck?, note? }`; header `X-API-Key`; 201 mới, 200 `idempotentReplay:true` khi gửi lại; phản hồi có `transactionDate`, `visibleInReportDate`, `to.toNo`, `to.status`, `to.lines`; `GET /requests/{mã}`. Mã nhà máy V3 khớp `ou` của MOCK_SV (DN, BD, VL2, HG, BD1, BD2).
- **Thêm:** body nhận `plannedShipDate` và `plannedReceiveDate` (YYYY-MM-DD, tùy chọn); phản hồi `to.plannedShipDate`, `to.plannedReceiveDate`. V3 gửi `plannedReceiveDate` = ngày xuất dự kiến + `TransferLeadDays`, tính ở domain V3, để MOCK_SV không phải biết cấu hình của V3 (Q-112).
- **Băm chống trùng:** chỉ gồm `from`, `to`, `lines` (mã nguyên liệu, số lượng) như hiện nay. `plannedShipDate` và `plannedReceiveDate` **không được băm** (Q-109, Q-112): gửi lại với ngày khác nhận 200 replay, giữ hai ngày của lần đầu.
- **Tự chuyển Shipped:** khi ngày nghiệp vụ tới `plannedShipDate`, TO thành Shipped với ngày xuất đúng ngày đó. Cách làm phải giữ tính xác định: dựng lại từ nhật ký cho cùng kết quả, bộ file của ngày trước ngày giao dịch không đổi một byte.
- **Tự chuyển Received:** khi ngày nghiệp vụ tới `plannedReceiveDate`, TO đã Shipped thành Received với ngày nhận đúng ngày đó; không có `plannedReceiveDate` thì dừng ở Shipped.
- **Phải kiểm ở T1:** nếu không đủ tồn tại ngày xuất thì TO giữ Created, không tự Received, và ghi vào lỗi nhật ký của engine, không làm hỏng lần dựng lại.
- **Triển khai:** cập nhật container `erp-mock` trên LXC 101 trước khi bật T3 trên production.

## 6. Migration 010 (T2)

File `database/migrations/010_transfer_request_erp.sql`, chạy lại được:

1. `ALTER TABLE dbo.fact_Transfer_Request ADD PlannedShipDate DATE NULL`.
2. Xóa rồi tạo lại `CK_Batch_Type`, thêm `N'ERP_API'` (7 ký tự, vừa `NVARCHAR(12)`).
3. Cập nhật cùng lúc `database/schema/PremixTrack_V3_Schema.sql`, `database/schema/PremixTrack_V3_ERD.mermaid`, `database/baseline.json` (cột 262 → 263; số CHECK giữ 76).

Lần ghi `ERP_API`: mỗi TO do V3 thêm một dòng `sys_Import_Batch` (file đã đưa TO vào trước thì không tạo lần ghi, AC-SUP-14.23), `SnapshotDate` = `transactionDate` của ERP, `CutoffDate` NULL, `FileName` = `ERP_API:<mã đề nghị>`, `TotalRows` = `ValidRows` = 1, `ImportedBy` = người Đồng ý.

Vì sao chọn `transactionDate`: `usp_Import_Transfer` chỉ ghi đè khi ngày chốt của dòng cũ ≤ ngày chốt của file. File đầu tiên chứa TO này có ngày chốt đúng bằng `transactionDate`. Nếu dùng "hôm nay" thì file đó bị bỏ qua và trạng thái TO lùi lại một ngày.

## 7. Danh sách stored procedure

Mỗi SP một file trong `database/procedures/<module>/`, có TRY…CATCH…THROW, chỉ `THROW 504xx`, chỉ trả dữ liệu thô (G3, G7).

| SP | Loại | Việc |
|---|---|---|
| `usp_TransferRequest_BeginApprove` | Mới | Khóa dòng; không có → 50404; khác SENT → 50409; lưu `PlannedShipDate`; ghi nhật ký `transfer-request.approve` và `transfer-request.erp-send` |
| `usp_TransferRequest_ConfirmErpTransfer` | Mới | Một transaction: khóa dòng; đã MATCHED hoặc đã hủy → 50409; số TO gắn đề nghị khác → 50409; tạo lần ghi `ERP_API`; thêm dòng TO nếu chưa có khóa (số TO, nguyên liệu), có rồi thì giữ nguyên; chuyển MATCHED; ghi `transfer-request.erp-result` SUCCESS |
| `usp_TransferRequest_LogErpFailure` | Mới | Ghi `transfer-request.erp-result` FAILURE kèm mã lỗi; không đổi trạng thái |
| `usp_TransferRequest_GetTimeline` | Mới | Trả thô: đề nghị, dòng nhật ký của đề nghị, dòng TO đã gắn |
| `usp_TransferRequest_List` | Sửa | Thêm cột `PlannedShipDate` ở cuối, sắp xếp được theo cột này (GV-08) |
| `usp_Position_LoadSnapshot` | Sửa | Chỉ thêm tập 17 `PlannedTransfers` ở cuối: số TO, nhà máy cho, nhà máy nhận, nguyên liệu, `TransferQtyKg`, `PlannedShipDate`; điều kiện TO Created, đề nghị MATCHED, có ngày xuất dự kiến, nhà máy cho hoặc nhà máy nhận thuộc phạm vi |
| `usp_Import_ListBatches` | Sửa | Ẩn `ERP_API` (Q-118) |
| `usp_Import_ListIssues` | Sửa | Ẩn `ERP_API` theo `BatchID`: nếu không, mở thẳng chi tiết hoặc file gốc của lần ghi này sẽ lỗi 500 vì loại đó không có thư mục lưu file (Q-118, thêm ở T2) |

Các SP lấy ngày chốt mới nhất (`usp_DataFreshness_Get`, `usp_Import_GetLatest`, `usp_Transfer_List`, `usp_Transfer_GetByNumber`) đã lọc theo danh sách loại file nên **không phải sửa**.

## 8. API và domain (T3)

- **Domain:** `transfer-request/domain/requestRules.ts` thêm kiểm ngày xuất dự kiến; `position/domain/projectStock.ts` là nơi duy nhất đặt luồng BR-69, gồm công thức P + L và các biên Q-117; `transferSuggestion.ts` nhận thêm lượng TO Created (BR-60); `suggestPurchaseQty.ts` nhận thêm lượng TO Created và hàng đang đi đường (BR-25a, BR-62, Q-110). `tier1Arrivals` dùng chung nên Danh sách cần mua và nút Đề xuất đổi theo (Q-111); phải thêm test cho kg âm ở `suggestDeliveries`.
- **Port:** `ErpTransferGateway` ở `transfer-request/ports.ts`; bản cài đặt ở `transfer-request/infrastructure/`, dùng lại cấu hình nguồn, header `X-API-Key`, Service Token Cloudflare và quy tắc 424 của client đọc ERP.
- **Lỗi:** thêm `ERP_REJECTED` vào `UpstreamErrorCode`. Dùng 424, không dùng 5xx vì Cloudflare thay phản hồi 5xx bằng trang HTML.
- **Đường dẫn:** xem M14 mục 3.

## 8a. Ảnh hưởng của Q-110 (gợi ý mua trừ hàng đang đi đường)

Dữ liệu đi đường đã có sẵn ở kết quả vị thế (`inTransitKg`), nên phần này **không cần sửa SP**. Phải đổi và chạy lại:

| Nơi | Thành phần | Việc |
|---|---|---|
| Tab Gợi ý (M08) | `position/domain/suggestPurchaseQty.ts`, `purchase-request/services/list-suggestions.service.ts`, `suggestion-query.ts`, `dto/purchase-request.dto.ts` | Thêm hai khoản trừ và hai trường trả về |
| Chi tiết dòng gợi ý | `client/src/purchase-requests/DetailPanels.tsx`, `purchaseRequestApi.ts`, chữ VI/EN | Hiện TO Created và hàng đang đi đường để người dùng hiểu số gợi ý |
| Nguồn điều chuyển (BR-61) | `transfer-request/services/load-transfer-sources.service.ts` | Không sửa code, lượng thiếu đổi theo `ListSuggestionsService`; phải kiểm lại số đề xuất |
| Test hiện có | `unit/suggestPurchaseQty.test.ts`, `unit/transferRequestDomain.test.ts`, `unit/transferRequestUi.test.ts`, `unit/positionSqlContract.test.ts`, `e2e/purchase-request.e2e.test.ts`, `e2e/transfer-request.e2e.test.ts`, `support/positionFakes.ts`, `support/transferRequestFakes.ts` | Cập nhật dữ liệu giả và thêm ca `AC-SUP-14.30`; không làm yếu ca cũ |
| AC đã nghiệm thu | AC-SUP-07.1, AC-SUP-13.1, .2, .5 | Số liệu không có hàng đi đường nên đáp án giữ nguyên; chạy lại để xác nhận |

## 9. Biến cấu hình nguồn ghi ERP

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `ERP_WRITE_SOURCE` (mới) | Mã một nguồn trong danh sách nguồn ERP; là nơi duy nhất V3 được ghi | Trống = từ chối ghi (`ERP_NOT_CONFIGURED`) |
| `ERP_SOURCES`, `ERP_SOURCE_<MÃ>_URL`, `_KEY`, `_LABEL`, `_CF_ACCESS_ID`, `_CF_ACCESS_SECRET` (đã có) | Khai báo nguồn | Như `docs/operations/erp-nguon.md` |
| `ERP_BASE_URL`, `ERP_API_KEY` (đã có) | Nguồn `default` | Như cũ |
| `ERP_TIMEOUT_MS` (đã có) | Thời gian chờ mỗi lời gọi | 15000 |

Thêm biến vào `server/.env.example` với giá trị trống và cập nhật `docs/operations/erp-nguon.md` ở T3. Giá trị khóa không ghi vào repo.

## 10. Rủi ro

| Rủi ro | Hệ quả | Giảm thiểu |
|---|---|---|
| Mất phản hồi sau khi ERP đã tạo TO | ERP có TO, V3 còn SENT | Bấm lại nhận replay; Hủy phải tra ERP trước (Q-108) |
| Hủy đúng lúc một lần gửi khác đang chờ ERP | ERP có TO, V3 CANCELLED | `_ConfirmErpTransfer` từ chối, ghi FAILURE kèm số TO để xử lý tay |
| `npm run reset-demo` ở MOCK_SV đặt lại bộ đếm số TO | Số TO mới trùng số cũ trong V3 | Khi đặt lại MOCK_SV phải khôi phục V3 về bản sao lưu tương ứng; SP trả 50409, không ghi đè |
| Nạp file TO trước, file On Hand sau trong cùng ngày | Dư của D tạm cao hơn cho tới khi nạp đủ bộ | Hướng dẫn nạp đủ bộ 5 file; chỉ là số hiển thị tạm |
| Kg âm đi vào `suggestDeliveries` | Đề xuất lịch giao sai | Test đáp án tính tay trước khi nối |
| TO đã xuất nhưng ngày xuất sau ngày chốt đang xem (nạp thiếu bộ file hoặc xem ngày cũ) | BR-69 và BR-20 đều không tính, gợi ý mua tạm cao hơn | Hướng dẫn nạp đủ bộ 5 file; không trừ hai lần nên không làm thiếu dữ liệu |
| Tập 17 làm chậm `usp_Position_LoadSnapshot` | Bảng vị thế chậm hơn | Đo execution plan ở T2; chưa thêm chỉ mục khi chưa có số đo |
| Chiều cao khung chi tiết vượt trần | Vi phạm AC-POS-01.29, .33 | Chỉ đổi nhãn nút, đo lại ở VI và EN; phiên `thanh-chi-tiet-cap` đang sửa cùng khu vực nên phải cắt nhánh sau khi phiên đó merge |
| Đóng băng 27/11 sát lịch | Thiếu thời gian nghiệm thu | Làm theo T1 → T5, tắt tính năng bằng `ERP_WRITE_SOURCE` nếu chưa ổn |

## 11. Kịch bản demo

1. Chọn cặp thiếu, bấm Tạo TO, xác nhận, thấy dòng SENT.
2. Bấm Đồng ý, chọn ngày xuất dự kiến, thấy số `HQ/TO/99…` và TO "Chưa xuất".
3. Mở chi tiết hai nhà máy, đối chiếu dự phóng.
4. Trỏ `ERP_WRITE_SOURCE` sang nguồn offline, khởi động lại, Đồng ý một đề nghị khác: thấy lỗi, đề nghị giữ SENT, nhật ký có FAILURE. Trỏ lại nguồn thật, bấm lại: thành công.
5. Tới ngày xuất dự kiến, lấy file từ ERP và nạp: TO thành "Đang đi đường". Tới ngày nhận dự kiến, MOCK_SV tự chuyển Received (Q-112); lấy file và nạp: dòng thời gian đủ sáu bước.

## 12. Cách quay lui

1. **Nhanh, không đụng CSDL:** xóa `ERP_WRITE_SOURCE` khỏi `.env`, khởi động lại server. Nút Đồng ý khóa, các chức năng F09 khác chạy như cũ, **trừ** Hủy và Hết hạn của đề nghị đã từng gửi ERP: hai thao tác này trả 424 `ERP_NOT_CONFIGURED` và đề nghị giữ SENT cho tới khi đặt lại nguồn ghi, vì V3 không tra được ERP đã có TO hay chưa (Q-108, AC-SUP-14.14, chủ dự án chốt 18/11/2026). Đề nghị chưa từng gửi ERP vẫn Hủy, Hết hạn được.
2. **Quay code:** revert PR của T4, T3. TO đã tạo vẫn là TO thường, file nạp sau tiếp tục ghi đè. Dòng `PlannedShipDate` không còn được đọc nên dự phóng về như trước.
3. **Quay CSDL (chỉ khi chưa có dữ liệu `ERP_API`):** phục hồi bốn SP đã sửa từ git, xóa bốn SP mới, tạo lại `CK_Batch_Type` bản cũ, xóa cột `PlannedShipDate`. Đã có dòng `ERP_API` thì **không** quay CSDL; dùng cách 1 hoặc phục hồi từ bản sao lưu.
4. **MOCK_SV:** triển khai lại bản `86516e2`; hai trường `plannedShipDate`, `plannedReceiveDate` trong nhật ký bị bỏ qua.

## 13. Lệnh SQL chủ dự án tự chạy

Chỉ chạy sau khi PR của T2 đã có các file này và chủ dự án duyệt từng lệnh. Agent không chạy. Kết nối lấy từ biến môi trường `SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`.

```powershell
sqlcmd -C -f 65001 -b -Q "BACKUP DATABASE PremixTrack_V3 TO DISK = N'<đường dẫn sao lưu>\PremixTrack_V3_truoc_010.bak' WITH COPY_ONLY, INIT, CHECKSUM"
```

```powershell
sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i database/migrations/010_transfer_request_erp.sql
```

```powershell
foreach ($f in 'BeginApprove','ConfirmErpTransfer','LogErpFailure','GetTimeline','List') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/transfer-request/usp_TransferRequest_$f.sql" }
```

```powershell
foreach ($f in 'position/usp_Position_LoadSnapshot','import/usp_Import_ListBatches','import/usp_Import_ListIssues') { sqlcmd -C -d PremixTrack_V3 -f 65001 -b -I -i "database/procedures/$f.sql" }
```

Kiểm tra bằng test (ghi trong transaction rồi hoàn tác, G8), chạy trong thư mục `server/`:

```powershell
npm run test:db
```

Kiểm tra sau khi chạy (chỉ đọc), đo tập 17 và cách quay lui: `docs/operations/local-development.md` mục 25.

Thứ tự triển khai production: MOCK_SV → sao lưu → migration → SP → server → đặt `ERP_WRITE_SOURCE` → giao diện.

## 14. Đối chiếu chốt chặn

| Chốt | Cách đáp ứng |
|---|---|
| G1 | Mọi script chạy bằng `sqlcmd -f 65001` |
| G2 | Sửa cùng lúc migration, schema, ERD, `baseline.json` |
| G3 | Công thức chỉ ở `domain/`; SP trả dữ liệu thô |
| G4 | Test đáp án tính tay theo AC-SUP-14.16 → .19, .30 |
| G5 | Guard quyền, phạm vi ALL, từ chối khi chưa cấu hình nguồn ghi |
| G6 | Không gom chuyến, không JRP, một đề nghị một TO |
| G7 | SP chỉ `THROW 50400/50404/50409` |
| G8 | Test ghi chạy trong transaction rồi hoàn tác |
| G9 | "Hôm nay" lấy từ hàm chung theo `APP_TIMEZONE`, truyền vào SP |
| G10 | Không dùng hàm chỉ có ở SQL Server 2022 |
