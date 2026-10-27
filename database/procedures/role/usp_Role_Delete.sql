-- ============================================================================
-- usp_Role_Delete — xóa vai trò chưa có người dùng + nhật ký trong MỘT transaction (F01c, A4; AC-ADM-04.4, .5).
-- Không có vai trò → 50404; vai trò hệ thống (ADMIN) → 50403. Còn người dùng → KHÔNG xóa, trả một dòng UserCount
-- (lớp Service đổi thành 409 kèm số người); xóa được thì không trả dòng nào. Dòng quyền xóa theo (ON DELETE CASCADE).
-- Nhật ký role.delete: Detail theo BR-53 {"added":[],"removed":[mã quyền đã có…]}.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_Delete
    @RoleCode      NVARCHAR(30),
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @IsSystem BIT, @Found NVARCHAR(30);
        SELECT @Found = RoleCode, @IsSystem = IsSystem
        FROM dbo.sys_Role WITH (UPDLOCK, HOLDLOCK)
        WHERE RoleCode = @RoleCode;

        IF @Found IS NULL
            THROW 50404, N'Không có vai trò này', 1;
        IF @IsSystem = 1
            THROW 50403, N'Vai trò hệ thống ADMIN không xóa được', 1;

        DECLARE @UserCount INT = (SELECT COUNT(*) FROM dbo.sys_User u WHERE u.RoleCode = @RoleCode);
        IF @UserCount > 0
        BEGIN
            COMMIT TRANSACTION;   -- chưa đổi gì; COMMIT (không ROLLBACK) để không hủy transaction ngoài của người gọi
            SELECT @UserCount AS UserCount;
            RETURN;
        END;

        DECLARE @Removed NVARCHAR(MAX) =
            (SELECT STRING_AGG(N'"' + CAST(rp.PermissionCode AS NVARCHAR(MAX)) + N'"', N',') WITHIN GROUP (ORDER BY rp.PermissionCode)
             FROM dbo.sys_Role_Permission rp WHERE rp.RoleCode = @RoleCode);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"added":[],"removed":[' + ISNULL(@Removed, N'') + N']}' AS NVARCHAR(1000));

        DELETE FROM dbo.sys_Role WHERE RoleCode = @RoleCode;

        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'role.delete',
            @EntityType = N'sys_Role', @EntityKey = @RoleCode, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
