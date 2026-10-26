-- ============================================================================
-- usp_Material_UpdateAttributes — sửa thuộc tính riêng của web trên NL: PIC, số lẻ hiển thị (F02b, BR-31, AC-ADM-05.5).
-- Chỉ hai cột này; mã, tên, Category, Nhóm… lấy từ Master Data nên SP không nhận (AC-02.01). Nạp lại Master không đụng hai cột
-- này (usp_Import_MasterData). Ghi dòng + nhật ký 'material.update' trong MỘT transaction, Detail theo BR-53:
-- {"old":{"pic":…,"displayDecimals":…},"new":{…}}. Không có NL → 50404; số lẻ ngoài 0–3 → 50400 (lớp an toàn, CK_dim_Material_Dec).
-- Trả MỘT dòng: MaterialID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Material_UpdateAttributes
    @MaterialID      INT,
    @Pic             NVARCHAR(100) = NULL,
    @DisplayDecimals TINYINT,
    @ActorUserID     INT,
    @ActorUsername   NVARCHAR(50),
    @IpAddress       NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldPic NVARCHAR(100), @OldDec TINYINT, @Code NVARCHAR(20), @Found BIT = 0;
        SELECT @OldPic = m.PIC, @OldDec = m.DisplayDecimals, @Code = m.MaterialCode, @Found = 1
        FROM dbo.dim_Material m WITH (UPDLOCK, HOLDLOCK)
        WHERE m.MaterialID = @MaterialID;

        IF @Found = 0
            THROW 50404, N'Không có nguyên liệu này', 1;
        IF @DisplayDecimals IS NULL OR @DisplayDecimals > 3
            THROW 50400, N'Số lẻ hiển thị phải từ 0 đến 3', 1;

        DECLARE @NewPic NVARCHAR(100) = NULLIF(LTRIM(RTRIM(@Pic)), N'');
        UPDATE dbo.dim_Material SET PIC = @NewPic, DisplayDecimals = @DisplayDecimals WHERE MaterialID = @MaterialID;

        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @OldPic AS pic, @OldDec AS displayDecimals FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @NewPic AS pic, @DisplayDecimals AS displayDecimals FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'material.update',
            @EntityType = N'dim_Material', @EntityKey = @Code, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @MaterialID AS MaterialID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
