-- ============================================================================
-- usp_Auth_ChangePassword — người dùng đổi mật khẩu của mình (F01a, đặc tả 5.1, AC-01.06).
-- Lớp Service đã so mật khẩu cũ (bcrypt) và kiểm mật khẩu mới ≥ 8 ký tự; SP chỉ nhận HASH mới (BR-29).
-- Một transaction: khóa dòng tài khoản, ghi hash mới, ghi nhật ký (GV-09) — lỗi giữa chừng thì không đổi gì.
-- Tài khoản không còn hoặc đã khóa → THROW 50401 (phiên không còn hiệu lực), lớp an toàn khi bị khóa giữa chừng.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_ChangePassword
    @UserID       INT,
    @PasswordHash NVARCHAR(255),
    @IpAddress    NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @PasswordHash IS NULL OR LEN(@PasswordHash) = 0
            THROW 50400, N'Thiếu mật khẩu mới', 1;

        BEGIN TRANSACTION;

        DECLARE @Username NVARCHAR(50);
        SELECT @Username = u.Username
        FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK)
        WHERE u.UserID = @UserID AND u.IsActive = 1;

        IF @Username IS NULL
            THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

        UPDATE dbo.sys_User
        SET PasswordHash = @PasswordHash, UpdatedAt = SYSUTCDATETIME()
        WHERE UserID = @UserID;

        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @UserID, @Username = @Username, @Action = N'auth.change-password',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
