-- ============================================================================
-- usp_Role_Update — sửa tên, mô tả, phạm vi và thay toàn bộ quyền của vai trò + nhật ký trong MỘT transaction
-- (F01c, đặc tả 5.1, A2 → A4; AC-ADM-04.2, .3, .4). Mã vai trò là khóa, không đổi (A2).
-- Lớp Service đã kiểm dạng dữ liệu và mã quyền theo danh mục (A1). SP giữ lớp an toàn:
--   không có vai trò → 50404; vai trò hệ thống (ADMIN) → 50403 (A4); tên rỗng, phạm vi lạ, mã quyền sai dạng → 50400;
--   trùng tên với vai trò khác → 50409; đổi sang ASSIGNED khi còn tài khoản chưa gán nhà máy → 50400 nêu tên (A3).
-- Hiệu lực ở request kế tiếp của người dùng thuộc vai trò vì quyền đọc từ CSDL mỗi request (A6).
-- Nhật ký role.update: Detail theo BR-53 {"added":[…],"removed":[…]} (chỉ phần quyền đổi).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_Update
    @RoleCode      NVARCHAR(30),
    @RoleName      NVARCHAR(100),
    @Description   NVARCHAR(250) = NULL,
    @FactoryScope  NVARCHAR(10),
    @Permissions   dbo.PermissionCodeList READONLY,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @RoleName IS NULL OR LEN(LTRIM(RTRIM(@RoleName))) = 0
            THROW 50400, N'Tên vai trò không được rỗng', 1;
        IF @FactoryScope IS NULL OR @FactoryScope NOT IN (N'ALL', N'ASSIGNED')
            THROW 50400, N'Phạm vi nhà máy phải là ALL hoặc ASSIGNED', 1;
        IF EXISTS (SELECT 1 FROM @Permissions p WHERE LEN(p.Code) = 0 OR (REPLACE(REPLACE(p.Code, N'.', N''), N'-', N'') COLLATE Latin1_General_BIN) LIKE N'%[^abcdefghijklmnopqrstuvwxyz]%')
            THROW 50400, N'Có mã quyền sai dạng', 1;

        BEGIN TRANSACTION;

        DECLARE @IsSystem BIT, @OldScope NVARCHAR(10);
        SELECT @IsSystem = IsSystem, @OldScope = FactoryScope
        FROM dbo.sys_Role WITH (UPDLOCK, HOLDLOCK)
        WHERE RoleCode = @RoleCode;

        IF @OldScope IS NULL
            THROW 50404, N'Không có vai trò này', 1;
        IF @IsSystem = 1
            THROW 50403, N'Vai trò hệ thống ADMIN không sửa quyền, phạm vi', 1;
        IF EXISTS (SELECT 1 FROM dbo.sys_Role WITH (UPDLOCK, HOLDLOCK) WHERE RoleName = LTRIM(RTRIM(@RoleName)) AND RoleCode <> @RoleCode)
            THROW 50409, N'Tên vai trò đã có', 1;

        IF @FactoryScope = N'ASSIGNED' AND @OldScope <> N'ASSIGNED'
        BEGIN
            DECLARE @NoFactory NVARCHAR(MAX) =
                (SELECT STRING_AGG(CAST(u.Username AS NVARCHAR(MAX)), N', ') WITHIN GROUP (ORDER BY u.Username)
                 FROM dbo.sys_User u
                 WHERE u.RoleCode = @RoleCode
                   AND NOT EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = u.UserID));
            IF @NoFactory IS NOT NULL
            BEGIN
                DECLARE @Msg NVARCHAR(2048) = LEFT(N'Còn tài khoản chưa gán nhà máy, không đổi được sang ASSIGNED: ' + @NoFactory, 2048);
                THROW 50400, @Msg, 1;
            END;
        END;

        SELECT rp.PermissionCode INTO #Old FROM dbo.sys_Role_Permission rp WHERE rp.RoleCode = @RoleCode;

        DELETE rp FROM dbo.sys_Role_Permission rp
        WHERE rp.RoleCode = @RoleCode
          AND NOT EXISTS (SELECT 1 FROM @Permissions p WHERE p.Code = rp.PermissionCode);
        INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
        SELECT @RoleCode, p.Code FROM @Permissions p
        WHERE NOT EXISTS (SELECT 1 FROM #Old o WHERE o.PermissionCode = p.Code);

        UPDATE dbo.sys_Role
        SET RoleName = LTRIM(RTRIM(@RoleName)), Description = @Description, FactoryScope = @FactoryScope,
            UpdatedAt = SYSUTCDATETIME(), UpdatedBy = @ActorUserID
        WHERE RoleCode = @RoleCode;

        DECLARE @Added NVARCHAR(MAX) =
            (SELECT STRING_AGG(N'"' + CAST(p.Code AS NVARCHAR(MAX)) + N'"', N',') WITHIN GROUP (ORDER BY p.Code)
             FROM @Permissions p WHERE NOT EXISTS (SELECT 1 FROM #Old o WHERE o.PermissionCode = p.Code));
        DECLARE @Removed NVARCHAR(MAX) =
            (SELECT STRING_AGG(N'"' + CAST(o.PermissionCode AS NVARCHAR(MAX)) + N'"', N',') WITHIN GROUP (ORDER BY o.PermissionCode)
             FROM #Old o WHERE NOT EXISTS (SELECT 1 FROM @Permissions p WHERE p.Code = o.PermissionCode));
        DECLARE @Detail NVARCHAR(1000) =
            CAST(N'{"added":[' + ISNULL(@Added, N'') + N'],"removed":[' + ISNULL(@Removed, N'') + N']}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'role.update',
            @EntityType = N'sys_Role', @EntityKey = @RoleCode, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
