-- ============================================================================
-- usp_Report_ForecastChanges — báo cáo R4 "Biến động dự báo" của F10 (M15 mục 4; US-RPT-04, BR-74, BR-75, BR-79), chỉ đọc.
-- SP chỉ lọc và trả dòng thô của MỘT tháng. Dựng phiên bản theo nhà máy, chênh kg và %, chọn phiên bản "đang dùng" (BR-55,
-- pickForecastVersion) và nhãn "không có dự báo" (BR-79) đều ở domain (G3). Không gọi giờ hệ thống (G9).
-- Tham số: @PeriodMonth (ngày 1 của tháng, bắt buộc; sai → THROW 50400, service đã kiểm trước, đây là lớp phòng thủ),
--   @FactoryID, @MaterialID, @Search (mã, tên nguyên liệu; thoát \ % _ [ như usp_TransferRequest_List), @OnlyUserID (phạm vi, BR-75, G5: mẫu usp_Transfer_List).
-- "Chỉ dòng có thay đổi" là việc của domain (cần so các phiên bản), không lọc ở đây.
-- Trả BỐN tập kết quả:
--   (1) SnapshotDate: ngày chốt C mới nhất (lần nạp bộ 5 file; không tính MASTER); NULL nếu chưa nạp gì.
--   (2) Dự báo: mọi phiên bản của tháng, mỗi dòng (VersionDate, nhà máy, nguyên liệu, ForecastQtyKg), đã lọc theo nhà máy, nguyên liệu, tìm kiếm.
--   (3) cfg_Forecast_Selection của tháng đó (lựa chọn file chốt theo nhà máy, BR-55), theo phạm vi nhà máy.
--   (4) Phiên bản có trong tháng theo nhà máy (FactoryID, VersionDate), KHÔNG lọc theo nguyên liệu và tìm kiếm: để domain biết một nhà máy
--       có file ở phiên bản đó dù nguyên liệu đang lọc không có dòng (AC-RPT-04.3 "không có dự báo", BR-79).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_ForecastChanges
    @PeriodMonth DATE          = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @OnlyUserID  INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @PeriodMonth IS NULL OR DAY(@PeriodMonth) <> 1
            THROW 50400, N'Tháng dự báo không hợp lệ (cần ngày 1 của tháng)', 1;

        DECLARE @SnapshotDate DATE = (
            SELECT MAX(b.SnapshotDate) FROM dbo.sys_Import_Batch b
            WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'));

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        -- Nhà máy thỏa bộ lọc và phạm vi, dùng chung cho tập (2), (3), (4). Bảng nhỏ (vài nhà máy).
        SELECT f.FactoryID, f.FactoryCode, f.FactoryName
        INTO #Fac
        FROM dbo.dim_Factory f
        WHERE (@FactoryID IS NULL OR f.FactoryID = @FactoryID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = f.FactoryID));

        SELECT m.MaterialID, m.MaterialCode, m.MaterialName
        INTO #Mat
        FROM dbo.dim_Material m
        WHERE (@MaterialID IS NULL OR m.MaterialID = @MaterialID)
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        -- (1)
        SELECT @SnapshotDate AS SnapshotDate;

        -- (2) mọi phiên bản của tháng (domain dựng phiên bản, chênh, nhãn).
        SELECT d.PeriodMonth, d.VersionDate, d.FactoryID, f.FactoryCode, f.FactoryName,
               d.MaterialID, m.MaterialCode, m.MaterialName, d.ForecastQtyKg
        FROM dbo.fact_Demand_Forecast d
        JOIN #Fac f ON f.FactoryID  = d.FactoryID
        JOIN #Mat m ON m.MaterialID = d.MaterialID
        WHERE d.PeriodMonth = @PeriodMonth
        ORDER BY d.VersionDate, f.FactoryCode, m.MaterialCode;

        -- (3) lựa chọn file chốt của tháng (theo nhà máy, không theo nguyên liệu).
        SELECT s.SelectionID, s.PeriodMonth, s.FactoryID, s.VersionDate, s.EffectiveDate
        FROM dbo.cfg_Forecast_Selection s
        JOIN #Fac f ON f.FactoryID = s.FactoryID
        WHERE s.PeriodMonth = @PeriodMonth
        ORDER BY s.FactoryID, s.EffectiveDate, s.SelectionID;

        -- (4) phiên bản có trong tháng theo nhà máy, không lọc nguyên liệu.
        SELECT d.FactoryID, d.VersionDate
        FROM dbo.fact_Demand_Forecast d
        JOIN #Fac f ON f.FactoryID = d.FactoryID
        WHERE d.PeriodMonth = @PeriodMonth
        GROUP BY d.FactoryID, d.VersionDate
        ORDER BY d.VersionDate, d.FactoryID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
