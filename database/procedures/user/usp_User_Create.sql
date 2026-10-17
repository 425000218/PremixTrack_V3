-- ============================================================================
-- usp_User_Create — tạo tài khoản + nhà máy gán + nhật ký trong MỘT transaction (F01b, đặc tả 5.1, GV-09).
-- Lớp Service đã kiểm dữ liệu (domain/userRules.ts), A7 và hash mật khẩu (BR-29: SP chỉ nhận hash).
-- SP giữ lớp an toàn (plan TASK-B02 D8): vai trò phải tồn tại, nhà máy phải tồn tại, vai trò ASSIGNED phải có
-- ít nhất một nhà máy (A3), username không trùng (khóa UPDLOCK, HOLDLOCK để hai lệnh tạo cùng lúc không lọt).
-- Trả 1 dòng: UserID mới.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_Create
    @Username      NVARCHAR(50),
    @PasswordHash  NVARCHAR(255),
    @FullName      NVARCHAR(150),
    @Email         NVARCHAR(200) = NULL,
    @RoleCode      NVARCHAR(30),
    @FactoryIds    dbo.IdList READONLY,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @PasswordHash IS NULL OR LEN(@PasswordHash) = 0
            THROW 50400, N'Thiếu mật khẩu', 1;

        BEGIN TRANSACTION;

        DECLARE @Scope NVARCHAR(10);
        SELECT @Scope = r.FactoryScope FROM dbo.sys_Role r WITH (HOLDLOCK) WHERE r.RoleCode = @RoleCode;
        IF @Scope IS NULL
            THROW 50400, N'Vai trò không tồn tại', 1;

        IF EXISTS (SELECT 1 FROM @FactoryIds f WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory d WHERE d.FactoryID = f.Id))
            THROW 50400, N'Có nhà máy không tồn tại', 1;

        IF @Scope = N'ASSIGNED' AND NOT EXISTS (SELECT 1 FROM @FactoryIds)
            THROW 50400, N'Vai trò chỉ thấy nhà máy được gán: phải có ít nhất một nhà máy', 1;

        IF EXISTS (SELECT 1 FROM dbo.sys_User WITH (UPDLOCK, HOLDLOCK) WHERE Username = @Username)
            THROW 50409, N'Tên đăng nhập đã có', 1;

        INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, Email, RoleCode, IsActive)
        VALUES (@Username, @PasswordHash, @FullName, @Email, @RoleCode, 1);
        DECLARE @UserID INT = CAST(SCOPE_IDENTITY() AS INT);

        INSERT INTO dbo.sys_User_Factory (UserID, FactoryID)
        SELECT @UserID, f.Id FROM @FactoryIds f;

        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        DECLARE @Detail NVARCHAR(1000) = N'Tạo tài khoản ' + @Username + N', vai trò ' + @RoleCode;
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'user.create',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;

        SELECT @UserID AS UserID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
