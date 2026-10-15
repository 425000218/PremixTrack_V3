-- ============================================================================
-- usp_Audit_Write — ghi MỘT dòng nhật ký thao tác (GV-09, đặc tả E.2 "Hệ thống").
-- sys_Audit_Log chỉ thêm dòng: SP này chỉ INSERT. Không ghi mật khẩu, hash, token vào @Detail.
-- Gọi lẻ (đăng nhập đúng/sai) hoặc từ SP khác trong cùng transaction (ví dụ usp_Auth_ChangePassword).
-- OccurredAt lấy mặc định SYSUTCDATETIME() của bảng: là thời điểm kỹ thuật (UTC), không phải ngày nghiệp vụ.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Audit_Write
    @UserID     INT            = NULL,   -- NULL khi đăng nhập sai bằng tên không tồn tại, hoặc CLI không có người thao tác
    @Username   NVARCHAR(50)   = NULL,   -- tên đã nhập / tên người thao tác, để tra cứu
    @Action     NVARCHAR(50),            -- ví dụ auth.login, auth.change-password, user.create
    @EntityType NVARCHAR(50)   = NULL,   -- ví dụ sys_User
    @EntityKey  NVARCHAR(100)  = NULL,
    @Result     NVARCHAR(10),            -- SUCCESS / FAILURE
    @Detail     NVARCHAR(1000) = NULL,
    @IpAddress  NVARCHAR(45)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @Action IS NULL OR LEN(LTRIM(RTRIM(@Action))) = 0
            THROW 50400, N'Nhật ký thao tác thiếu tên hành động', 1;
        IF @Result IS NULL OR @Result NOT IN (N'SUCCESS', N'FAILURE')
            THROW 50400, N'Kết quả của nhật ký thao tác phải là SUCCESS hoặc FAILURE', 1;

        INSERT INTO dbo.sys_Audit_Log (UserID, Username, Action, EntityType, EntityKey, Result, Detail, IpAddress)
        VALUES (@UserID, @Username, LTRIM(RTRIM(@Action)), @EntityType, @EntityKey, @Result, @Detail, @IpAddress);
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
