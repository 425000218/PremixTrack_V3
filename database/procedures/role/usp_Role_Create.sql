-- ============================================================================
-- usp_Role_Create — tạo vai trò + quyền + nhật ký trong MỘT transaction (F01c, đặc tả 5.1, A1 → A3; AC-ADM-04.1, .3).
-- Lớp Service đã kiểm mẫu mã (A2), tên, mô tả, phạm vi, mã quyền theo danh mục ở code (A1). SP giữ lớp an toàn:
-- sai mẫu mã, tên rỗng, phạm vi lạ, mã quyền sai dạng → 50400; trùng mã hoặc trùng tên → 50409. Lỗi giữa chừng → không còn
-- vai trò dở (ROLLBACK). Vai trò mới luôn IsSystem = 0.
-- Nhật ký role.create: Detail theo BR-53 {"added":[mã quyền…],"removed":[]}.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_Create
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
        IF @RoleCode IS NULL OR LEN(@RoleCode) NOT BETWEEN 2 AND 30
           OR @RoleCode COLLATE Latin1_General_BIN NOT LIKE N'[A-Z]%'
           OR @RoleCode COLLATE Latin1_General_BIN LIKE N'%[^A-Z0-9_]%'
            THROW 50400, N'Mã vai trò 2–30 ký tự: chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ', 1;
        IF @RoleName IS NULL OR LEN(LTRIM(RTRIM(@RoleName))) = 0
            THROW 50400, N'Tên vai trò không được rỗng', 1;
        IF @FactoryScope IS NULL OR @FactoryScope NOT IN (N'ALL', N'ASSIGNED')
            THROW 50400, N'Phạm vi nhà máy phải là ALL hoặc ASSIGNED', 1;
        IF EXISTS (SELECT 1 FROM @Permissions p WHERE LEN(p.Code) = 0 OR (REPLACE(REPLACE(p.Code, N'.', N''), N'-', N'') COLLATE Latin1_General_BIN) LIKE N'%[^abcdefghijklmnopqrstuvwxyz]%')
            THROW 50400, N'Có mã quyền sai dạng', 1;

        BEGIN TRANSACTION;

        IF EXISTS (SELECT 1 FROM dbo.sys_Role WITH (UPDLOCK, HOLDLOCK) WHERE RoleCode = @RoleCode)
            THROW 50409, N'Mã vai trò đã có', 1;
        IF EXISTS (SELECT 1 FROM dbo.sys_Role WITH (UPDLOCK, HOLDLOCK) WHERE RoleName = LTRIM(RTRIM(@RoleName)))
            THROW 50409, N'Tên vai trò đã có', 1;

        INSERT INTO dbo.sys_Role (RoleCode, RoleName, Description, FactoryScope, IsSystem, UpdatedBy)
        VALUES (@RoleCode, LTRIM(RTRIM(@RoleName)), @Description, @FactoryScope, 0, @ActorUserID);

        INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
        SELECT @RoleCode, p.Code FROM @Permissions p;

        DECLARE @Added NVARCHAR(MAX) =
            (SELECT STRING_AGG(N'"' + CAST(p.Code AS NVARCHAR(MAX)) + N'"', N',') WITHIN GROUP (ORDER BY p.Code) FROM @Permissions p);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"added":[' + ISNULL(@Added, N'') + N'],"removed":[]}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'role.create',
            @EntityType = N'sys_Role', @EntityKey = @RoleCode, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
