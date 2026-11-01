-- ============================================================================
-- usp_Auth_RevokeUserRefreshTokens — thu hồi MỌI refresh token còn hiệu lực của một người dùng (Q-012, US-ALL-03, AC-ALL-03.5).
-- Gọi khi đổi mật khẩu, quản trị đặt lại mật khẩu, khóa hoặc xóa tài khoản. Không tìm thấy người dùng hoặc không có token: trả 0, không lỗi.
-- Trả MỘT dòng { RevokedCount }. @Now do app truyền vào (G9).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_RevokeUserRefreshTokens
    @UserID  INT,
    @Now     DATETIME2(0)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @UserID IS NULL OR @Now IS NULL
            THROW 50400, N'Thiếu mã người dùng hoặc thời điểm thu hồi', 1;

        BEGIN TRANSACTION;

        UPDATE dbo.sys_Refresh_Token SET RevokedAt = @Now
        WHERE UserID = @UserID AND RevokedAt IS NULL;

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
