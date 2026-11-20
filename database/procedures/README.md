# Stored procedure (GV-03)

Mọi thao tác dữ liệu của ứng dụng đi qua stored procedure. Login ứng dụng chỉ có quyền `EXECUTE` trên schema `dbo` (`database/scripts/01_create_app_login.sql`).

## Quy ước

- Tên `dbo.usp_<Module>_<HànhĐộng>`: chủ dự án chốt C4 ngày 15/10/2026, không dùng `sp_`. Ví dụ `usp_Block_Create`, `usp_Position_LoadSnapshot`. `ProcedureService` từ chối tên sai mẫu.
- Mỗi procedure một file: `database/procedures/<module>/usp_<Module>_<HànhĐộng>.sql`. Kiểu bảng cho TVP đặt ở `database/procedures/_types/` (chạy trước).
- Dùng `CREATE OR ALTER PROCEDURE`, `SET NOCOUNT ON; SET XACT_ABORT ON;`.
- `BEGIN TRY … END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH`. Thao tác nhiều bước phải bọc trong `BEGIN TRAN … COMMIT`.
- Lỗi nghiệp vụ chỉ báo bằng `THROW 50400 | 50401 | 50403 | 50404 | 50409, N'<thông báo cho người dùng>', 1;`. Không dùng `RAISERROR` (G7). Exception Filter đổi các mã này sang HTTP 400/401/403/404/409.
- Chỉ đọc, ghi dữ liệu thô. Công thức nằm ở `server/src/modules/*/domain/`, không có `/ 30`, `* 30`, `ISNULL(LeadTimeDays, 7)` (G3).
- "Hôm nay" do ứng dụng truyền vào qua tham số `@Today DATE` (G9). Không dùng `GETDATE()` để lấy ngày nghiệp vụ.
- Chỗ đọc rồi ghi (kiểm tổng rồi chèn, cấp mã) dùng khóa `WITH (UPDLOCK, HOLDLOCK)` trong transaction.
- Bảng chỉ thêm dòng `sys_Audit_Log`, `fact_Demand_Override` và `cfg_Forecast_Selection`: không SP nào được UPDATE, DELETE, TRUNCATE hay MERGE ba bảng này (cũng do `sqlGuards.test.ts` kiểm).
- Không dùng hàm chỉ có ở SQL Server 2022 (G10). Test `server/tests/unit/sqlGuards.test.ts` quét thư mục này.
- Chạy bằng `database/scripts/run-sql.ps1 -Step procedures`, script này luôn dùng `sqlcmd -f 65001`.

## Mẫu

```sql
CREATE OR ALTER PROCEDURE dbo.usp_Module_Action
    @SomeID INT,
    @Today  DATE,
    @UserID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.SomeTable WITH (UPDLOCK, HOLDLOCK) WHERE SomeID = @SomeID)
            THROW 50404, N'Không tìm thấy bản ghi', 1;

        -- ghi dữ liệu thô …

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
```

## Danh sách

| Module | Procedure | Việc | Bước |
|---|---|---|---|
| audit | `usp_Audit_Write` | Thêm một dòng `sys_Audit_Log` | 1 |
| auth | `usp_Auth_GetUserForLogin` | UserID, hash, IsActive theo tên đăng nhập (để so mật khẩu) | 1 |
| auth | `usp_Auth_GetCurrentUser` | Người dùng + vai trò + phạm vi + nhà máy + quyền, gọi mỗi request (A6) | 1 |
| auth | `usp_Auth_ChangePassword` | Ghi hash mới + nhật ký trong một transaction | 1 |
| auth | `usp_Auth_CreateInitialAdmin` | Tạo ADMIN đầu tiên (CLI), khóa chống tạo trùng | 1 |
| _types | `dbo.IdList` | Kiểu bảng TVP (danh sách mã số), dùng cho nhà máy gán | 2 |
| user | `usp_User_List` | Danh sách tài khoản: lọc, tìm, sắp xếp, phân trang; trả 2 tập (tổng, trang) | 2 |
| user | `usp_User_Get` | Một tài khoản (đọc lại sau khi ghi) | 2 |
| user | `usp_User_Create` | Tạo tài khoản + nhà máy (TVP) + nhật ký, một transaction | 2 |
| user | `usp_User_Update` | Sửa, khóa / mở khóa + nhật ký (`user.update` / `user.lock` / `user.unlock`) | 2 |
| user | `usp_User_SetFactories` | Thay nhà máy gán (TVP) + nhật ký | 2 |
| user | `usp_User_SetPassword` | Đặt lại mật khẩu (nhận hash) + nhật ký | 2 |
| user | `usp_User_Delete` | Đếm dữ liệu D3 (gồm nhật ký); không có thì xóa + nhật ký, có thì trả từng loại | 2 |
| role | `usp_Role_List` | Vai trò + quyền + số người dùng | 2 |
| factory | `usp_Factory_List` | Nhà máy: lọc, tìm, sắp xếp, phân trang, giới hạn theo nhà máy gán | 2 |

Thứ tự chạy: `run-sql.ps1 -Step procedures` chạy `_types/` trước, sau đó theo tên đường dẫn (`audit/`, `auth/`, `factory/`, `role/`, `user/`). SQL Server cho phép tạo SP gọi SP chưa có (chỉ báo cảnh báo), nhưng giữ thứ tự này để không có cảnh báo.

## Dự báo của usp_Position_LoadSnapshot (đã dọn FC-DROP-OLD-COLS)

`usp_Position_LoadSnapshot` trả 16 tập (15 tập đầu như dưới; tập 16 `TransferInbound` thêm ở F09, BR-62, xem mục F09 cuối file): dự báo của cặp do `position/domain/forecastSelection.ts` chọn từ tập 13 → 15 (BR-55). Hai cột chuyển tiếp `ForecastQtyKg`, `ForecastVersionDate` (BR-14 cũ, `OUTER APPLY` chọn version) ở tập 2 **đã bỏ** vì mã trên production không còn đọc chúng; chạy SP mới trước hay sau khi deploy mã đều an toàn. Không thêm lại phép chọn version trong SQL.

## F09 Đề nghị điều chuyển (TASK-TR-DB, migration 009)

6 SP mới trong `transfer-request/` (mỗi SP một file; chỉ trả dữ liệu thô, công thức dư, thiếu, đề xuất nằm ở `domain/` của server, G3):

| Module | Procedure | Việc |
|---|---|---|
| transfer-request | `usp_TransferRequest_LoadSuggestionData` | 3 tập: cặp (NM, NL) đang theo dõi kèm tồn ngày chốt; tổng SENT đi từ cặp; tổng SENT đến cặp. Vị thế của từng nhà máy lấy bằng `usp_Position_LoadSnapshot` (@MaterialID, mọi nhà máy), không chép lại |
| transfer-request | `usp_TransferRequest_Create` | Tạo MỘT đề nghị + nhật ký trong một transaction; mã `TRyyMMdd-nnn` dưới khóa dải; kiểm hai cặp đang theo dõi; tùy chọn kiểm tổng SENT đi dưới khóa (50409) và ghi ngữ cảnh nhật ký (Q-120) |
| transfer-request | `usp_TransferRequest_List` | Lọc, tìm, sắp xếp, phân trang (Tất cả / 50 / 20 / 10), phạm vi nhà máy (bên cho HOẶC bên nhận); 2 tập (tổng, trang) |
| transfer-request | `usp_TransferRequest_ListMatchCandidates` | Dòng TO thật có thể khớp một đề nghị (BR-65) |
| transfer-request | `usp_TransferRequest_ChangeStatus` | SENT → MATCHED (kèm số TO) / EXPIRED / CANCELLED + nhật ký; 404, 409, 400 |
| transfer-request | `usp_TransferRequest_GetForExport` | Đề nghị đã chọn để xuất Excel (TVP `dbo.IdList`) |

3 SP đã sửa, **chỉ THÊM ở cuối** nên mã đọc theo vị trí hoặc theo tên cột cũ vẫn chạy: `usp_Position_LoadSnapshot` (tập 16 `TransferInbound`: tổng SENT đến từng cặp, để trừ vào gợi ý mua theo BR-62), `usp_Config_Get` (cột cuối `TransferLeadDays`), `usp_Config_Update` (tham số tùy chọn `@TransferLeadDays`, NULL = giữ nguyên). Chạy migration 009 trước, rồi các SP: `docs/operations/local-development.md` mục 24.

## F09 Đồng ý tạo TO (TASK-tao-to bước T2, migration 010)

4 SP mới trong `transfer-request/`:

| Module | Procedure | Việc |
|---|---|---|
| transfer-request | `usp_TransferRequest_BeginApprove` | Khóa dòng, kiểm SENT, lưu ngày xuất dự kiến, ghi nhật ký rồi COMMIT trước khi gọi ERP |
| transfer-request | `usp_TransferRequest_ConfirmErpTransfer` | Một transaction: lần ghi `ERP_API`, dòng TO Created nếu chưa có, chuyển MATCHED, nhật ký SUCCESS |
| transfer-request | `usp_TransferRequest_LogErpFailure` | Ghi nhật ký FAILURE kèm mã lỗi, không đổi trạng thái |
| transfer-request | `usp_TransferRequest_GetTimeline` | 3 tập thô: đề nghị, nhật ký, dòng TO đã gắn |

4 SP đã sửa, **chỉ THÊM** nên API hiện tại vẫn chạy: `usp_TransferRequest_List` (cột cuối `PlannedShipDate`), `usp_Position_LoadSnapshot` (tập 17 `PlannedTransfers`, BR-69), `usp_Import_ListBatches` và `usp_Import_ListIssues` (ẩn lần ghi `ERP_API`, Q-118). Chạy migration 010 trước, rồi các SP: `docs/operations/local-development.md` mục 25.

## F10 Báo cáo (M15, bước B3 — R2 Nhập theo NCC)

Thư mục `report/`, SP chỉ đọc (không transaction), dữ liệu thô, gom kỳ ở `domain/` của server (G3). Không migration, không đổi schema.

| Module | Procedure | Việc |
|---|---|---|
| report | `usp_Report_SupplierReceipts` | 1 tập: từng dòng phiếu nhận `fact_PO_Receipt` trong `[@From, @To]`; lọc nhà máy, NL, NCC; tìm mã/tên NCC và NL (thoát `% _ [`); phạm vi `@OnlyUserID`; khoảng sai → 50400 |

## F10 Báo cáo (M15, bước B2 — R1 Lịch nhập)

Cùng thư mục `report/`, SP chỉ đọc, dữ liệu thô; đặt ngày dự kiến (max(ngày xuất + L, C+1)…), gom kỳ, chênh, tổng ở `server/src/modules/reports/domain/inboundSchedule.ts` (G3). Không migration, không đổi schema.

| Module | Procedure | Việc |
|---|---|---|
| report | `usp_Report_InboundSchedule` | 6 tập: (1) ngày chốt C; (2) kế hoạch giao theo (ngày, nhà máy, NCC); (3) phiếu nhận ngày ≤ C theo (ngày, nhà máy, NCC); (4) dòng TO liên quan kèm `PlannedShipDate` của đề nghị MATCHED; (5) đề nghị SENT; (6) tổng PO còn lại bản C theo nhà máy. Lọc nhà máy, NL, NCC, loại nguồn; tìm (thoát `% _ [`); phạm vi `@OnlyUserID`; khoảng sai hoặc loại nguồn lạ → 50400 |
| report | `usp_Report_MaterialConsumption` | 4 tập: (1) ngày chốt C; (2) Movement `WipIssueQtyKg` (MTD) trong khoảng, cộng dòng ngày chốt liền trước `@From` cùng tháng của từng cặp (nhà máy, NL); (3) mọi phiên bản dự báo các tháng trong khoảng; (4) `cfg_Forecast_Selection` các tháng đó. Lọc nhà máy, NL, Category, Nhóm; tìm mã/tên NL (thoát `% _ [`); phạm vi `@OnlyUserID`; khoảng sai → 50400 |
