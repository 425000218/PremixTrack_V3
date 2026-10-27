-- ============================================================================
-- usp_Role_Get — một vai trò theo mã, cùng cột với usp_Role_List (F01c). Không có dòng = không có vai trò (Service trả 404).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_Get
    @RoleCode NVARCHAR(30)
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
        WHERE r.RoleCode = @RoleCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
