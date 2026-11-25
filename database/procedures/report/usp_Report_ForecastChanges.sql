-- ============================================================================
-- usp_Report_ForecastChanges — báo cáo R4 "Biến động dự báo" của F10 (M15 mục 4; US-RPT-04, BR-74, BR-75, BR-79, Q-131), chỉ đọc.
-- R4 so các LẦN NẠP Forecast (VersionDate) với nhau, xuyên tháng (bỏ ô chọn tháng). SP chỉ lọc và trả dòng thô của các lần nạp được chọn;
-- chênh kg, %, "Mới", tổng, lọc "có thay đổi/giảm" và sắp xếp ở domain (G3). Không gọi giờ hệ thống (G9).
-- Tham số: @VersionDates (các ngày YYYY-MM-DD cách nhau dấu phẩy, bắt buộc; rỗng hoặc sai định dạng → THROW 50400, service đã kiểm trước,
--   đây là lớp phòng thủ), @FactoryID, @MaterialGroup (Premix / Ngoài premix), @Category, @MaterialID, @Search (mã, tên nguyên liệu; thoát \ % _ [
--   như usp_TransferRequest_List), @OnlyUserID (phạm vi, BR-75, G5: mẫu usp_Transfer_List).
-- Tháng dự báo của một (nhà máy, lần nạp) là tháng SỚM NHẤT của nhà máy đó trong lần nạp (BR-79); SP chỉ giữ dòng của tháng ấy, xác định TRƯỚC
-- khi lọc nguyên liệu để bộ lọc không làm đổi tháng được chọn. Mỗi (lần nạp, nhà máy, nguyên liệu) vì thế còn đúng một dòng.
-- Trả MỘT tập kết quả: (1) VersionDate, PeriodMonth, nhà máy, nguyên liệu (kèm Nhóm, Loại), ForecastQtyKg.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_ForecastChanges
    @VersionDates  NVARCHAR(MAX) = NULL,
    @FactoryID     INT           = NULL,
    @MaterialGroup NVARCHAR(20)  = NULL,
    @Category      NVARCHAR(50)  = NULL,
    @MaterialID    INT           = NULL,
    @Search        NVARCHAR(100) = NULL,
    @OnlyUserID    INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT TRY_CONVERT(DATE, LTRIM(RTRIM(s.value)), 23) AS VersionDate
        INTO #Ver
        FROM STRING_SPLIT(ISNULL(@VersionDates, N''), N',') s
        WHERE LEN(LTRIM(RTRIM(s.value))) > 0;

        IF NOT EXISTS (SELECT 1 FROM #Ver) OR EXISTS (SELECT 1 FROM #Ver WHERE VersionDate IS NULL)
            THROW 50400, N'Danh sách ngày nạp không hợp lệ (cần các ngày YYYY-MM-DD cách nhau dấu phẩy)', 1;

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        -- Nhà máy thỏa bộ lọc và phạm vi. Bảng nhỏ (vài nhà máy).
        SELECT f.FactoryID, f.FactoryCode, f.FactoryName
        INTO #Fac
        FROM dbo.dim_Factory f
        WHERE (@FactoryID IS NULL OR f.FactoryID = @FactoryID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = f.FactoryID));

        SELECT m.MaterialID, m.MaterialCode, m.MaterialName, m.MaterialGroup, m.Category
        INTO #Mat
        FROM dbo.dim_Material m
        WHERE (@MaterialID IS NULL OR m.MaterialID = @MaterialID)
          AND (@MaterialGroup IS NULL OR m.MaterialGroup = @MaterialGroup)
          AND (@Category IS NULL OR m.Category = @Category)
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        -- Tháng sớm nhất của từng (nhà máy, lần nạp), tính trước khi lọc nguyên liệu.
        SELECT d.FactoryID, d.VersionDate, MIN(d.PeriodMonth) AS PeriodMonth
        INTO #Pm
        FROM dbo.fact_Demand_Forecast d
        JOIN #Ver v ON v.VersionDate = d.VersionDate
        JOIN #Fac f ON f.FactoryID   = d.FactoryID
        GROUP BY d.FactoryID, d.VersionDate;

        -- (1)
        SELECT d.VersionDate, d.PeriodMonth, d.FactoryID, f.FactoryCode, f.FactoryName,
               d.MaterialID, m.MaterialCode, m.MaterialName, m.MaterialGroup, m.Category, d.ForecastQtyKg
        FROM dbo.fact_Demand_Forecast d
        JOIN #Pm  p ON p.FactoryID = d.FactoryID AND p.VersionDate = d.VersionDate AND p.PeriodMonth = d.PeriodMonth
        JOIN #Fac f ON f.FactoryID  = d.FactoryID
        JOIN #Mat m ON m.MaterialID = d.MaterialID
        ORDER BY d.VersionDate, f.FactoryCode, m.MaterialCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
