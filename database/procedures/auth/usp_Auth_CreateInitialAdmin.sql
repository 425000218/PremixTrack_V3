-- ============================================================================
-- usp_Auth_CreateInitialAdmin — tạo tài khoản ADMIN ĐẦU TIÊN (CLI `npm run create-admin`, F01a).
-- Chỉ chạy được khi chưa có ADMIN nào đang hoạt động; tài khoản sau tạo qua quản lý tài khoản (bước 2).
-- Kiểm "chưa có ADMIN" và "tên chưa dùng" rồi chèn trong MỘT transaction có khóa UPDLOCK, HOLDLOCK (Phụ lục B:
-- đọc rồi ghi đồng thời), để hai lần chạy cùng lúc không tạo hai ADMIN. Nhận HASH, không nhận mật khẩu (BR-29).
-- Trả 1 dòng: UserID của tài khoản mới. Ghi nhật ký user.create (UserID người thao tác NULL: chạy từ CLI).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_CreateInitialAdmin
    @Username     NVARCHAR(50),
    @PasswordHash NVARCHAR(255),
    @FullName     NVARCHAR(150),
    @Email        NVARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @PasswordHash IS NULL OR LEN(@PasswordHash) = 0
            THROW 50400, N'Thiếu mật khẩu', 1;

        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.sys_Role WHERE RoleCode = N'ADMIN')
            THROW 50404, N'Chưa có vai trò ADMIN: chạy seed (database/seed/02_sys_Role.sql) trước', 1;

        IF EXISTS (SELECT 1 FROM dbo.sys_User WITH (UPDLOCK, HOLDLOCK) WHERE RoleCode = N'ADMIN' AND IsActive = 1)
            THROW 50409, N'Đã có tài khoản ADMIN đang hoạt động; tạo thêm tài khoản qua màn hình quản lý tài khoản', 1;

        IF EXISTS (SELECT 1 FROM dbo.sys_User WITH (UPDLOCK, HOLDLOCK) WHERE Username = @Username)
            THROW 50409, N'Tên đăng nhập đã tồn tại', 1;

        DECLARE @Created TABLE (UserID INT NOT NULL);
        INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, Email, RoleCode)
        OUTPUT INSERTED.UserID INTO @Created (UserID)
        VALUES (@Username, @PasswordHash, @FullName, @Email, N'ADMIN');

        DECLARE @UserID INT = (SELECT UserID FROM @Created);
        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = NULL, @Username = @Username, @Action = N'user.create',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS',
            @Detail = N'Tạo ADMIN đầu tiên bằng CLI';

        COMMIT TRANSACTION;

        SELECT @UserID AS UserID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
