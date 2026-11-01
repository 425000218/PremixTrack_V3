-- ============================================================================
-- usp_Auth_RotateRefreshToken — xoay vòng refresh token (Q-012, US-ALL-03, AC-ALL-03.2, AC-ALL-03.3).
-- Một transaction: khóa dòng token cũ (UPDLOCK, HOLDLOCK) → kiểm → đánh dấu UsedAt → chèn token mới. Hai request cùng token không thể cùng thành công:
-- request chậm hơn thấy UsedAt đã có và bị coi là dùng lại (reuse). Trả MỘT dòng { UserID }; Service đọc lại người dùng bằng usp_Auth_GetCurrentUser.
-- Mọi lỗi → THROW 50401 (G7); lỗi tham số → 50400. Thời điểm (@Now) và hạn của token mới (@NewExpiresAt) do app truyền vào (G9, G3).
--
-- Token cũ không tồn tại / đã thu hồi / hết hạn / tài khoản khóa: không đổi gì, ROLLBACK rồi THROW 50401.
-- Token cũ đã dùng (UsedAt có giá trị) mà bị trình lại (reuse detection, bản đơn giản): thu hồi mọi refresh token của người đó và ghi nhật ký auth.refresh.reuse.
--   >>> LỆCH CÓ CHỦ ĐÍCH khỏi khuôn "CATCH: ROLLBACK; THROW" của skill change-database: nếu THROW ngay trong transaction thì CATCH ROLLBACK
--   và việc thu hồi biến mất, kẻ cầm token bị đánh cắp vẫn dùng được các token còn lại. Vì vậy phải COMMIT việc thu hồi TRƯỚC, rồi mới THROW 50401
--   (lúc đó @@TRANCOUNT = 0 nên CATCH không rollback gì). Test: db/refreshToken.db.test.ts "reuse ... còn hiệu lực sau THROW".
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Auth_RotateRefreshToken
    @OldTokenHash  CHAR(64),
    @NewTokenHash  CHAR(64),
    @Now           DATETIME2(0),
    @NewExpiresAt  DATETIME2(0),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @OldTokenHash IS NULL OR LEN(@OldTokenHash) <> 64 OR @NewTokenHash IS NULL OR LEN(@NewTokenHash) <> 64
           OR @Now IS NULL OR @NewExpiresAt IS NULL OR @NewExpiresAt <= @Now
            THROW 50400, N'Thiếu hoặc sai dữ liệu refresh token', 1;

        DECLARE @TokenID BIGINT, @UserID INT, @UsedAt DATETIME2(0), @RevokedAt DATETIME2(0), @ExpiresAt DATETIME2(0);
        DECLARE @Reuse BIT = 0, @Username NVARCHAR(50), @Key NVARCHAR(100);

        BEGIN TRANSACTION;

        SELECT @TokenID = t.TokenID, @UserID = t.UserID, @UsedAt = t.UsedAt, @RevokedAt = t.RevokedAt, @ExpiresAt = t.ExpiresAt
        FROM dbo.sys_Refresh_Token t WITH (UPDLOCK, HOLDLOCK)
        WHERE t.TokenHash = @OldTokenHash;

        IF @TokenID IS NULL
            THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

        IF @UsedAt IS NOT NULL
        BEGIN
            -- Dùng lại token đã xoay vòng: thu hồi mọi refresh token của người đó, ghi nhật ký, COMMIT rồi mới báo lỗi.
            SET @Reuse = 1;

            UPDATE dbo.sys_Refresh_Token SET RevokedAt = @Now WHERE UserID = @UserID AND RevokedAt IS NULL;

            SELECT @Username = u.Username FROM dbo.sys_User u WHERE u.UserID = @UserID;
            SET @Key = CAST(@UserID AS NVARCHAR(100));
            EXEC dbo.usp_Audit_Write
                @UserID = @UserID, @Username = @Username, @Action = N'auth.refresh.reuse',
                @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'FAILURE',
                @Detail = N'Refresh token đã dùng bị trình lại; đã thu hồi mọi refresh token của người dùng', @IpAddress = @IpAddress;

            COMMIT TRANSACTION;
        END
        ELSE
        BEGIN
            IF @RevokedAt IS NOT NULL OR @ExpiresAt <= @Now
                THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

            IF NOT EXISTS (SELECT 1 FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK) WHERE u.UserID = @UserID AND u.IsActive = 1)
                THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

            UPDATE dbo.sys_Refresh_Token SET UsedAt = @Now WHERE TokenID = @TokenID;

            INSERT INTO dbo.sys_Refresh_Token (UserID, TokenHash, IssuedAt, ExpiresAt, IpAddress)
            VALUES (@UserID, @NewTokenHash, @Now, @NewExpiresAt, @IpAddress);

            COMMIT TRANSACTION;
        END;

        -- Ngoài transaction: nhánh reuse đã COMMIT việc thu hồi, giờ mới báo lỗi.
        IF @Reuse = 1
            THROW 50401, N'Phiên đăng nhập không còn hiệu lực', 1;

        SELECT @UserID AS UserID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
