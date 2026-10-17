-- ============================================================================
-- usp_Role_List — danh sách vai trò kèm mã quyền đã lưu và số người dùng (đặc tả 5.1 "Danh sách vai trò", E.2).
-- Bước 2 dùng làm ô chọn vai trò ở màn hình Tài khoản (plan TASK-B02 D2); bước 14 thêm lọc, phân trang, quản lý.
-- Permissions là chuỗi phân tách bằng dấu phẩy. Quyền thật của ADMIN (đủ danh mục, A4) tính ở domain/permissions.ts.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_List
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT r.RoleCode, r.RoleName, r.Description, r.FactoryScope, r.IsSystem,
               (SELECT STRING_AGG(CAST(rp.PermissionCode AS NVARCHAR(MAX)), N',') WITHIN GROUP (ORDER BY rp.PermissionCode)
                FROM dbo.sys_Role_Permission rp
                WHERE rp.RoleCode = r.RoleCode) AS Permissions,
               (SELECT COUNT(*) FROM dbo.sys_User u WHERE u.RoleCode = r.RoleCode) AS UserCount
        FROM dbo.sys_Role r
        ORDER BY r.IsSystem DESC, r.RoleCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
