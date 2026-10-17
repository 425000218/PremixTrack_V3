-- ============================================================================
-- usp_User_SetFactories — thay toàn bộ nhà máy gán của một tài khoản + nhật ký trong MỘT transaction (F01b).
-- Lớp Service đã kiểm A7 và phạm vi (domain checkFactoryScope). SP giữ lớp an toàn: tài khoản phải có (50404),
-- nhà máy phải tồn tại (50400), vai trò ASSIGNED không được còn 0 nhà máy (50400, A3).
-- Có hiệu lực ở request kế tiếp của người đó (A6).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_SetFactories
    @UserID        INT,
    @FactoryIds    dbo.IdList READONLY,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Scope NVARCHAR(10);
        SELECT @Scope = r.FactoryScope
        FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK)
        JOIN dbo.sys_Role r ON r.RoleCode = u.RoleCode
        WHERE u.UserID = @UserID;

        IF @Scope IS NULL
            THROW 50404, N'Không có tài khoản này', 1;

        IF EXISTS (SELECT 1 FROM @FactoryIds f WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory d WHERE d.FactoryID = f.Id))
            THROW 50400, N'Có nhà máy không tồn tại', 1;

        IF @Scope = N'ASSIGNED' AND NOT EXISTS (SELECT 1 FROM @FactoryIds)
            THROW 50400, N'Vai trò chỉ thấy nhà máy được gán: phải có ít nhất một nhà máy', 1;

        DELETE FROM dbo.sys_User_Factory WHERE UserID = @UserID;
        INSERT INTO dbo.sys_User_Factory (UserID, FactoryID)
        SELECT @UserID, f.Id FROM @FactoryIds f;

        UPDATE dbo.sys_User SET UpdatedAt = SYSUTCDATETIME() WHERE UserID = @UserID;

        DECLARE @List NVARCHAR(900) =
            (SELECT STRING_AGG(CAST(f.Id AS NVARCHAR(10)), N',') WITHIN GROUP (ORDER BY f.Id) FROM @FactoryIds f);
        DECLARE @Detail NVARCHAR(1000) = N'Nhà máy gán: ' + ISNULL(@List, N'(không có)');
        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'user.set-factories',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
