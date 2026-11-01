-- ============================================================================
-- usp_Auth_IssueRefreshToken — lưu refresh token mới khi đăng nhập thành công (Q-012, US-ALL-03, AC-ALL-03.1).
-- Lớp Service sinh chuỗi ngẫu nhiên 32 byte, băm SHA-256 (hex 64 ký tự) rồi chỉ truyền HASH; SP không bao giờ thấy token.
-- Mốc thời gian (@Now, @ExpiresAt) do app truyền vào (G9), SP không tự lấy giờ. Hạn sống (7 ngày) tính ở app, không ở SQL (G3).
-- Một transaction: khóa dòng tài khoản (phải còn hoạt động) rồi chèn; tài khoản không còn hoặc đã khóa → THROW 50401.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_IssueRefreshToken
    @UserID     INT,
    @TokenHash  CHAR(64),
    @Now        DATETIME2(0),
    @ExpiresAt  DATETIME2(0),
    @IpAddress  NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @UserID IS NULL OR @TokenHash IS NULL OR LEN(@TokenHash) <> 64 OR @Now IS NULL OR @ExpiresAt IS NULL OR @ExpiresAt <= @Now
            THROW 50400, N'Thiếu hoặc sai dữ liệu refresh token', 1;

        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK) WHERE u.UserID = @UserID AND u.IsActive = 1)
            THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

        INSERT INTO dbo.sys_Refresh_Token (UserID, TokenHash, IssuedAt, ExpiresAt, IpAddress)
        VALUES (@UserID, @TokenHash, @Now, @ExpiresAt, @IpAddress);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
