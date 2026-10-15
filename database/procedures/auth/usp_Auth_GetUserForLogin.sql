-- ============================================================================
-- usp_Auth_GetUserForLogin — thông tin để so mật khẩu khi đăng nhập (F01a, đặc tả 5.1).
-- Trả 0 hoặc 1 dòng: UserID, Username, PasswordHash, IsActive. Không trả dòng khi không có tên đăng nhập.
-- Chỉ đọc dữ liệu thô: so hash bcrypt, kiểm IsActive, quyết định thông báo lỗi chung là việc của lớp Service.
-- PasswordHash chỉ dùng trong server để so, không bao giờ trả ra API (BR-29).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_GetUserForLogin
    @Username NVARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT u.UserID, u.Username, u.PasswordHash, u.IsActive
        FROM dbo.sys_User u
        WHERE u.Username = @Username;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
