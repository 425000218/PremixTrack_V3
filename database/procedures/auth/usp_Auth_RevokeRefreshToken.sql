-- ============================================================================
-- usp_Auth_RevokeRefreshToken — thu hồi MỘT refresh token khi đăng xuất (Q-012, US-ALL-03, AC-ALL-03.4).
-- Tra theo hash của cookie. Không có token, token đã thu hồi hoặc đã dùng: không làm gì và không báo lỗi (đăng xuất phải chạy lại được,
-- và không để lộ token có tồn tại hay không). Trả MỘT dòng { RevokedCount } (0 hoặc 1). @Now do app truyền vào (G9).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_RevokeRefreshToken
    @TokenHash  CHAR(64),
    @Now        DATETIME2(0)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @TokenHash IS NULL OR LEN(@TokenHash) <> 64 OR @Now IS NULL
            THROW 50400, N'Thiếu hoặc sai dữ liệu refresh token', 1;

        BEGIN TRANSACTION;

        UPDATE dbo.sys_Refresh_Token SET RevokedAt = @Now
        WHERE TokenHash = @TokenHash AND RevokedAt IS NULL;

        DECLARE @Revoked INT = @@ROWCOUNT;

        COMMIT TRANSACTION;

        SELECT @Revoked AS RevokedCount;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
