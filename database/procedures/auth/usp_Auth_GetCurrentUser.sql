-- ============================================================================
-- usp_Auth_GetCurrentUser — người dùng + vai trò + phạm vi nhà máy + quyền trong MỘT lần gọi (A6, đặc tả E.2).
-- Guard đăng nhập gọi SP này MỖI request: khóa tài khoản, đổi vai trò, đổi quyền, đổi nhà máy có hiệu lực ngay.
-- Trả 0 hoặc 1 dòng. FactoryIds, Permissions là chuỗi phân tách bằng dấu phẩy (STRING_AGG, có từ SQL Server 2017).
-- Không có PasswordHash. Không lọc IsActive: tài khoản khóa → 401 là quy tắc của lớp Service.
-- Quyền thật của ADMIN (đủ danh mục, A4) tính ở domain/permissions.ts, không tính ở đây.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_GetCurrentUser
    @UserID INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT u.UserID, u.Username, u.FullName, u.Email, u.RoleCode, u.IsActive,
               r.RoleName, r.FactoryScope,
               (SELECT STRING_AGG(CAST(uf.FactoryID AS NVARCHAR(10)), N',') WITHIN GROUP (ORDER BY uf.FactoryID)
                FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = u.UserID) AS FactoryIds,
               (SELECT STRING_AGG(CAST(rp.PermissionCode AS NVARCHAR(MAX)), N',') WITHIN GROUP (ORDER BY rp.PermissionCode)
                FROM dbo.sys_Role_Permission rp
                WHERE rp.RoleCode = u.RoleCode) AS Permissions
        FROM dbo.sys_User u
        JOIN dbo.sys_Role r ON r.RoleCode = u.RoleCode
        WHERE u.UserID = @UserID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
