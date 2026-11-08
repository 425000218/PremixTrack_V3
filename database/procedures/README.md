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

## Cột chuyển tiếp của usp_Position_LoadSnapshot (FC-DROP-OLD-COLS)

Từ TASK-du-bao-chot PR-A, `usp_Position_LoadSnapshot` trả 15 tập: dự báo của cặp do `position/domain/forecastSelection.ts` chọn từ tập 13 → 15 (BR-55). Tập 2 **tạm thời** vẫn trả `ForecastQtyKg`, `ForecastVersionDate` theo BR-14 cũ (`OUTER APPLY`) **chỉ để mã cũ trên production** (đọc 12 tập đầu theo vị trí) chạy đúng khi SP được chạy trước lúc deploy mã mới. Hai cột này **không dùng để tính** (`selectForecast` bỏ qua). Xóa ở PR-B/PR-C khi mã cũ hết (việc FC-DROP-OLD-COLS, `docs/plans/TASK-du-bao-chot-plan.md` mục 8). Không thêm chỗ dùng mới cho hai cột này.
