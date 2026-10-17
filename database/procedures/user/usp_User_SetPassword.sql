-- ============================================================================
-- usp_User_SetPassword — người có quyền user.update đặt lại mật khẩu cho tài khoản khác (Q-052, F01b) + nhật ký
-- trong MỘT transaction. Lớp Service đã kiểm mật khẩu ≥ 8 ký tự, không cho chính mình (400), A7 (403) và hash
-- mật khẩu: SP chỉ nhận hash (BR-29), nhật ký không ghi mật khẩu, hash. Tài khoản không có → 50404.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_SetPassword
    @UserID        INT,
    @PasswordHash  NVARCHAR(255),
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @PasswordHash IS NULL OR LEN(@PasswordHash) = 0
            THROW 50400, N'Thiếu mật khẩu mới', 1;

        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.sys_User WITH (UPDLOCK, HOLDLOCK) WHERE UserID = @UserID)
            THROW 50404, N'Không có tài khoản này', 1;

        UPDATE dbo.sys_User
        SET PasswordHash = @PasswordHash, UpdatedAt = SYSUTCDATETIME()
        WHERE UserID = @UserID;

        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'user.reset-password',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
