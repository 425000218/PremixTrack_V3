-- ============================================================================
-- usp_User_Update — sửa họ tên, email, vai trò, trạng thái (khóa / mở khóa) + nhật ký trong MỘT transaction (F01b).
-- Lớp Service đã kiểm dữ liệu, A7, quy tắc tự thao tác (đặc tả 3.4). Có hiệu lực ở request kế tiếp của người đó
-- vì Guard đọc lại tài khoản mỗi request (A6). SP giữ lớp an toàn: tài khoản phải có (50404), vai trò phải tồn tại,
-- đổi sang vai trò ASSIGNED khi chưa có nhà máy → 50400 (A3, AC-T39.03).
-- Hành động nhật ký theo trạng thái cũ, mới: user.lock / user.unlock khi đổi IsActive, còn lại user.update;
-- Detail liệt kê tên trường đã đổi (không ghi giá trị họ tên, email).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_Update
    @UserID        INT,
    @FullName      NVARCHAR(150),
    @Email         NVARCHAR(200) = NULL,
    @RoleCode      NVARCHAR(30),
    @IsActive      BIT,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldFullName NVARCHAR(150), @OldEmail NVARCHAR(200), @OldRole NVARCHAR(30), @OldActive BIT;
        SELECT @OldFullName = u.FullName, @OldEmail = u.Email, @OldRole = u.RoleCode, @OldActive = u.IsActive
        FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK)
        WHERE u.UserID = @UserID;

        IF @OldRole IS NULL
            THROW 50404, N'Không có tài khoản này', 1;

        DECLARE @Scope NVARCHAR(10);
        SELECT @Scope = r.FactoryScope FROM dbo.sys_Role r WITH (HOLDLOCK) WHERE r.RoleCode = @RoleCode;
        IF @Scope IS NULL
            THROW 50400, N'Vai trò không tồn tại', 1;

        IF @Scope = N'ASSIGNED' AND NOT EXISTS (SELECT 1 FROM dbo.sys_User_Factory WHERE UserID = @UserID)
            THROW 50400, N'Gán nhà máy trước khi đổi sang vai trò chỉ thấy nhà máy được gán', 1;

        UPDATE dbo.sys_User
        SET FullName = @FullName, Email = @Email, RoleCode = @RoleCode, IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
        WHERE UserID = @UserID;

        DECLARE @Changed NVARCHAR(1000) =
              CASE WHEN @OldFullName <> @FullName THEN N'fullName, ' ELSE N'' END
            + CASE WHEN ISNULL(@OldEmail, N'') <> ISNULL(@Email, N'') THEN N'email, ' ELSE N'' END
            + CASE WHEN @OldRole <> @RoleCode THEN N'role ' + @OldRole + N' -> ' + @RoleCode + N', ' ELSE N'' END
            + CASE WHEN @OldActive <> @IsActive THEN N'isActive ' + CAST(@OldActive AS NVARCHAR(1)) + N' -> ' + CAST(@IsActive AS NVARCHAR(1)) + N', ' ELSE N'' END;
        DECLARE @Detail NVARCHAR(1000) =
            CASE WHEN LEN(@Changed) = 0 THEN N'Không đổi trường nào' ELSE N'Đổi: ' + LEFT(@Changed, LEN(@Changed) - 1) END;
        DECLARE @Action NVARCHAR(50) =
            CASE WHEN @OldActive = 1 AND @IsActive = 0 THEN N'user.lock'
                 WHEN @OldActive = 0 AND @IsActive = 1 THEN N'user.unlock'
                 ELSE N'user.update' END;

        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = @Action,
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
