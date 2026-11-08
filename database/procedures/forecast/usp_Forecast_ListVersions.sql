-- ============================================================================
-- usp_Forecast_ListVersions — file dự báo đã nạp theo (tháng, nhà máy, ngày bản), chỉ đọc (F03b, US-SUP-11, AC-SUP-11.1; BR-55, BR-56).
-- Mỗi dòng = một version của một nhà máy trong một tháng: PairCount = số dòng dự báo, TotalKg = tổng ForecastQtyKg (cộng dồn thô),
-- BatchID = lần nạp mới nhất đã ghi dòng của version-nhà máy này (BR-56: một version có thể do nhiều lần nạp ghi). KHÔNG có cột "Đang dùng":
-- nhãn Mặc định / Đã chọn do domain/forecastSelection.ts tính (G3).
-- Lọc: @PeriodMonth, @FactoryID. Tìm: tên file, mã/tên nhà máy. Sắp xếp theo cột cho phép (CASE, không SQL động); mặc định tháng mới nhất,
-- nhà máy, ngày bản mới nhất trước. @Limit NULL = lấy tất cả. Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Forecast_ListVersions
    @PeriodMonth DATE          = NULL,
    @FactoryID   INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @SortColumn  NVARCHAR(20)  = N'periodMonth',
    @SortDesc    BIT           = 1,
    @Offset      INT           = 0,
    @Limit       INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT d.PeriodMonth, d.FactoryID, d.VersionDate,
               MAX(d.ForecastWeek) AS ForecastWeek, MAX(d.BatchID) AS BatchID,
               COUNT(*) AS PairCount, SUM(d.ForecastQtyKg) AS TotalKg
        INTO #Versions
        FROM dbo.fact_Demand_Forecast d
        WHERE (@PeriodMonth IS NULL OR d.PeriodMonth = @PeriodMonth)
          AND (@FactoryID IS NULL OR d.FactoryID = @FactoryID)
        GROUP BY d.PeriodMonth, d.FactoryID, d.VersionDate;

        SELECT v.PeriodMonth, v.FactoryID, v.VersionDate
        INTO #Matched
        FROM #Versions v
        JOIN dbo.dim_Factory f ON f.FactoryID = v.FactoryID
        JOIN dbo.sys_Import_Batch b ON b.BatchID = v.BatchID
        WHERE @Pattern IS NULL
           OR b.FileName LIKE @Pattern ESCAPE N'\'
           OR f.FactoryCode LIKE @Pattern ESCAPE N'\'
           OR f.FactoryName LIKE @Pattern ESCAPE N'\';

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT v.PeriodMonth, v.FactoryID, f.FactoryCode, f.FactoryName, v.VersionDate, v.ForecastWeek, v.BatchID, b.FileName,
               b.ImportedAt, u.Username AS ImportedByUsername, u.FullName AS ImportedByName, v.PairCount, v.TotalKg
        FROM #Matched x
        JOIN #Versions v ON v.PeriodMonth = x.PeriodMonth AND v.FactoryID = x.FactoryID AND v.VersionDate = x.VersionDate
        JOIN dbo.dim_Factory f ON f.FactoryID = v.FactoryID
        JOIN dbo.sys_Import_Batch b ON b.BatchID = v.BatchID
        JOIN dbo.sys_User u ON u.UserID = b.ImportedBy
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'periodMonth' THEN v.PeriodMonth END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'periodMonth' THEN v.PeriodMonth END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode' THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode' THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'versionDate' THEN v.VersionDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'versionDate' THEN v.VersionDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'importedAt'  THEN b.ImportedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'importedAt'  THEN b.ImportedAt END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'fileName'    THEN b.FileName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'fileName'    THEN b.FileName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'pairCount'   THEN v.PairCount END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'pairCount'   THEN v.PairCount END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'totalKg'     THEN v.TotalKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'totalKg'     THEN v.TotalKg END DESC,
            v.PeriodMonth DESC, f.FactoryCode, v.VersionDate DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
