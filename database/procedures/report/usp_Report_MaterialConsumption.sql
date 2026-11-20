-- ============================================================================
-- usp_Report_MaterialConsumption — báo cáo R3 "Tiêu hao" của F10 (M15 mục 4; US-RPT-03, BR-74, BR-75, BR-78), chỉ đọc.
-- SP chỉ lọc và trả dòng thô. Tách tiêu hao từng ngày từ Wip Issue MTD (BR-15a, dailyMovement), chọn phiên bản dự báo (BR-55,
-- forecastSelection), gom tuần/tháng, tính % dự báo (BR-78) đều ở domain (G3). Không phép trừ hai ngày chốt, không gọi giờ hệ thống (G9).
-- Tham số: @From, @To (gồm hai đầu, bắt buộc, From <= To), @FactoryID, @MaterialID, @Category, @MaterialGroup, @Search, @OnlyUserID.
-- Sai khoảng → THROW 50400 (service đã kiểm trước, đây là lớp phòng thủ). Tìm theo mã, tên nguyên liệu (thoát \ % _ [ như usp_TransferRequest_List).
-- Phạm vi nhà máy (BR-75, G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó (mẫu usp_Transfer_List).
-- Ngày chốt liền trước: với MỖI cặp (nhà máy, nguyên liệu), lấy thêm dòng Movement ở ngày chốt lớn nhất < @From CÙNG THÁNG với @From
-- (MTD cộng dồn từ ngày 1, nên ngày đầu khoảng cần số của ngày trước để trừ; khác tháng thì không lấy, vì MTD đã về 0, BR-15a).
-- Trả BỐN tập kết quả:
--   (1) SnapshotDate: ngày chốt C mới nhất (lần nạp bộ 5 file; không tính MASTER); NULL nếu chưa nạp gì.
--   (2) Movement: (ngày chốt, nhà máy, nguyên liệu, WipIssueQtyKg MTD) trong [@From, @To] cộng dòng ngày chốt liền trước cùng tháng.
--   (3) Dự báo: mọi phiên bản (PeriodMonth, VersionDate, nhà máy, nguyên liệu, ForecastQtyKg) của các tháng có trong khoảng.
--   (4) cfg_Forecast_Selection của các tháng đó (lựa chọn file chốt theo nhà máy, BR-55).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_MaterialConsumption
    @From          DATE          = NULL,
    @To            DATE          = NULL,
    @FactoryID     INT           = NULL,
    @MaterialID    INT           = NULL,
    @Category      NVARCHAR(50)  = NULL,
    @MaterialGroup NVARCHAR(20)  = NULL,
    @Search        NVARCHAR(100) = NULL,
    @OnlyUserID    INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @From IS NULL OR @To IS NULL OR @From > @To
            THROW 50400, N'Khoảng ngày không hợp lệ (cần from và to, from không sau to)', 1;

        DECLARE @SnapshotDate DATE = (
            SELECT MAX(b.SnapshotDate) FROM dbo.sys_Import_Batch b
            WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'));

        -- Ngày 1 của tháng chứa @From: các tháng dự báo cần là từ đây đến @To.
        DECLARE @FirstMonth DATE = DATEFROMPARTS(YEAR(@From), MONTH(@From), 1);

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        -- Nhà máy và nguyên liệu thỏa bộ lọc, dùng chung cho tập (2), (3), (4). Bảng nhỏ (vài nhà máy, vài trăm nguyên liệu).
        SELECT f.FactoryID, f.FactoryCode, f.FactoryName
        INTO #Fac
        FROM dbo.dim_Factory f
        WHERE (@FactoryID IS NULL OR f.FactoryID = @FactoryID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = f.FactoryID));

        SELECT m.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup
        INTO #Mat
        FROM dbo.dim_Material m
        WHERE (@MaterialID IS NULL OR m.MaterialID = @MaterialID)
          AND (@Category IS NULL OR m.Category = @Category)
          AND (@MaterialGroup IS NULL OR m.MaterialGroup = @MaterialGroup)
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        -- (1)
        SELECT @SnapshotDate AS SnapshotDate;

        -- (2) Movement: trong khoảng, cộng dòng ngày chốt liền trước @From cùng tháng của chính cặp (nhà máy, nguyên liệu).
        SELECT v.SnapshotDate, v.FactoryID, f.FactoryCode, f.FactoryName,
               v.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup,
               v.WipIssueQtyKg
        FROM dbo.fact_Inventory_Movement v
        JOIN #Fac f ON f.FactoryID  = v.FactoryID
        JOIN #Mat m ON m.MaterialID = v.MaterialID
        WHERE v.SnapshotDate <= @To
          AND (   v.SnapshotDate >= @From
               OR v.SnapshotDate = (
                    SELECT MAX(p.SnapshotDate) FROM dbo.fact_Inventory_Movement p
                    WHERE p.FactoryID = v.FactoryID AND p.MaterialID = v.MaterialID
                      AND p.SnapshotDate < @From
                      AND YEAR(p.SnapshotDate) = YEAR(@From) AND MONTH(p.SnapshotDate) = MONTH(@From)))
        ORDER BY v.SnapshotDate, f.FactoryCode, m.MaterialCode;

        -- (3) dự báo: mọi phiên bản của các tháng có trong khoảng (domain chọn phiên bản theo BR-55).
        SELECT d.PeriodMonth, d.VersionDate, d.FactoryID, d.MaterialID, d.ForecastQtyKg
        FROM dbo.fact_Demand_Forecast d
        JOIN #Fac f ON f.FactoryID  = d.FactoryID
        JOIN #Mat m ON m.MaterialID = d.MaterialID
        WHERE d.PeriodMonth >= @FirstMonth AND d.PeriodMonth <= @To
        ORDER BY d.PeriodMonth, d.FactoryID, d.MaterialID, d.VersionDate;

        -- (4) lựa chọn file chốt của các tháng đó (theo nhà máy, không theo nguyên liệu).
        SELECT s.SelectionID, s.PeriodMonth, s.FactoryID, s.VersionDate, s.EffectiveDate
        FROM dbo.cfg_Forecast_Selection s
        JOIN #Fac f ON f.FactoryID = s.FactoryID
        WHERE s.PeriodMonth >= @FirstMonth AND s.PeriodMonth <= @To
        ORDER BY s.PeriodMonth, s.FactoryID, s.EffectiveDate, s.SelectionID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
