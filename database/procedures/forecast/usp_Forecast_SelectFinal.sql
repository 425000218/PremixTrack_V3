-- ============================================================================
-- usp_Forecast_SelectFinal — thêm MỘT dòng chọn file chốt dự báo của (tháng, nhà máy), hoặc "về mặc định" khi @VersionDate = NULL
-- (F03b, US-SUP-11; BR-55, BR-57, BR-53). cfg_Forecast_Selection chỉ THÊM dòng: không UPDATE, không DELETE. Dòng ghi cùng nhật ký
-- 'forecast.select' (chọn) hoặc 'forecast.reset' (về mặc định) trong MỘT transaction.
-- Quy tắc nghiệp vụ nằm ở lớp Service (domain, G3): chỉ chọn tháng của ngày chốt mới nhất và tháng sau (Q-070), ngày hiệu lực mặc định
-- và "không sau max(ngày chốt mới nhất, ngày 1 của tháng)" (BR-57; ngày do app truyền, G9). SP giữ ràng buộc dữ liệu: tháng là ngày 1,
-- ngày hiệu lực nằm trong tháng (cùng CK_FcSel_* để báo 50400 thay vì lỗi 547), nhà máy có và còn dùng (50404 / 50400), version được chọn
-- phải có ít nhất một dòng dự báo của nhà máy trong tháng (50404). Khóa UPDLOCK, HOLDLOCK khi kiểm version để không chọn đúng lúc file bị thay.
-- Nhật ký BR-53: Detail = {"old":{…}|null,"new":{…}}; old = dòng chọn mới nhất của (tháng, nhà máy) trước khi thêm (EffectiveDate, rồi
-- SelectionID lớn nhất — cùng quy tắc chọn dòng của domain). Trả MỘT dòng: SelectionID. Lỗi nghiệp vụ chỉ THROW 50400 / 50404 (G7).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Forecast_SelectFinal
    @PeriodMonth   DATE,
    @FactoryID     INT,
    @VersionDate   DATE          = NULL,
    @EffectiveDate DATE,
    @Reason        NVARCHAR(200) = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @Reason2 NVARCHAR(200) = NULLIF(LTRIM(RTRIM(@Reason)), N'');
        IF @PeriodMonth IS NULL OR DAY(@PeriodMonth) <> 1
            THROW 50400, N'Tháng dự báo phải là ngày 1 của tháng', 1;
        IF @EffectiveDate IS NULL OR @EffectiveDate < @PeriodMonth OR @EffectiveDate >= DATEADD(MONTH, 1, @PeriodMonth)
            THROW 50400, N'Ngày hiệu lực phải nằm trong tháng dự báo', 1;

        BEGIN TRANSACTION;

        DECLARE @FactoryActive BIT = (SELECT f.IsActive FROM dbo.dim_Factory f WHERE f.FactoryID = @FactoryID);
        IF @FactoryActive IS NULL
            THROW 50404, N'Không tìm thấy nhà máy', 1;
        IF @FactoryActive = 0
            THROW 50400, N'Nhà máy đã ngừng dùng', 1;

        IF @VersionDate IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM dbo.fact_Demand_Forecast d WITH (UPDLOCK, HOLDLOCK)
            WHERE d.PeriodMonth = @PeriodMonth AND d.FactoryID = @FactoryID AND d.VersionDate = @VersionDate)
            THROW 50404, N'Nhà máy không có file dự báo ngày này trong tháng', 1;

        -- Dòng chọn mới nhất của (tháng, nhà máy) trước khi thêm: giá trị "cũ" của nhật ký.
        DECLARE @OldID INT, @OldVersion DATE, @OldEffective DATE;
        SELECT TOP (1) @OldID = s.SelectionID, @OldVersion = s.VersionDate, @OldEffective = s.EffectiveDate
        FROM dbo.cfg_Forecast_Selection s
        WHERE s.PeriodMonth = @PeriodMonth AND s.FactoryID = @FactoryID
        ORDER BY s.EffectiveDate DESC, s.SelectionID DESC;

        INSERT INTO dbo.cfg_Forecast_Selection (PeriodMonth, FactoryID, VersionDate, EffectiveDate, Reason, SelectedBy)
        VALUES (@PeriodMonth, @FactoryID, @VersionDate, @EffectiveDate, @Reason2, @ActorUserID);
        DECLARE @SelectionID INT = SCOPE_IDENTITY();

        DECLARE @OldJson NVARCHAR(MAX) = CASE WHEN @OldID IS NULL THEN N'null' ELSE (
            SELECT CONVERT(NVARCHAR(10), @OldVersion, 23) AS versionDate, CONVERT(NVARCHAR(10), @OldEffective, 23) AS effectiveDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) END;
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT CONVERT(NVARCHAR(10), @PeriodMonth, 23) AS periodMonth, @FactoryID AS factoryId,
                   CONVERT(NVARCHAR(10), @VersionDate, 23) AS versionDate, CONVERT(NVARCHAR(10), @EffectiveDate, 23) AS effectiveDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Action NVARCHAR(50) = CASE WHEN @VersionDate IS NULL THEN N'forecast.reset' ELSE N'forecast.select' END;
        DECLARE @Key NVARCHAR(100) = CAST(@SelectionID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = @Action,
            @EntityType = N'cfg_Forecast_Selection', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @SelectionID AS SelectionID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
