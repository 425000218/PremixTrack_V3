-- ============================================================================
-- usp_Report_PoTracking — báo cáo R5 "Theo dõi PO" của F10 (M15 mục 4; US-RPT-05, BR-74, BR-75, BR-77, BR-80), chỉ đọc.
-- SP chỉ lọc và cộng thô; tuổi PO (BR-19c), cờ trễ, phần chưa có lịch (còn lại − kế hoạch sau S, BR-80), gom (PO, nhà máy, NL),
-- nhóm "Khác" (BR-77) đều ở domain poTracking.ts (G3). SP không tự lấy "hôm nay" (G9).
-- Tham số: @SnapshotDate (ngày chốt S; NULL = bản PO Pending mới nhất), @TrendFrom, @TrendTo (khoảng xu hướng; cùng NULL = không trả
-- dòng xu hướng; một NULL hoặc From > To -> THROW 50400), @FactoryID, @SupplierID, @MaterialID, @Search, @OnlyUserID.
-- @SnapshotDate khác NULL mà ngày đó không có bản PO Pending -> THROW 50404. @SnapshotDate NULL và chưa nạp PO Pending lần nào ->
-- không lỗi, tập (1) trả NULL và các tập còn lại rỗng (AC-RPT-05.8: trạng thái rỗng).
-- Phạm vi nhà máy (BR-75, G5): @OnlyUserID khác NULL -> chỉ nhà máy gán (mẫu usp_Transfer_List); không gán nhà máy nào -> không có dòng.
-- Tìm (thoát \ %, _, [ như usp_TransferRequest_List): số PO, mã và tên NCC, mã và tên nguyên liệu. Cùng bộ lọc áp cho tập (2), (3), (4).
-- Trả BỐN tập kết quả:
--   (1) SnapshotDate: ngày chốt S dùng.
--   (2) Dòng PO Pending bản S (mọi dòng, kể cả còn lại 0; domain loại dòng 0).
--   (3) Tổng kế hoạch giao có PlanDate > S theo (PONumber, nhà máy, NL), chỉ cho (PO, nhà máy, NL) có trong tập (2); kế hoạch không gắn số PO không tính.
--   (4) Tổng RemainingQtyKg theo (ngày chốt, NCC) trong khoảng xu hướng (chỉ ngày có bản, không nội suy).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_PoTracking
    @SnapshotDate DATE          = NULL,
    @TrendFrom    DATE          = NULL,
    @TrendTo      DATE          = NULL,
    @FactoryID    INT           = NULL,
    @SupplierID   INT           = NULL,
    @MaterialID   INT           = NULL,
    @Search       NVARCHAR(100) = NULL,
    @OnlyUserID   INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF (@TrendFrom IS NULL AND @TrendTo IS NOT NULL) OR (@TrendFrom IS NOT NULL AND @TrendTo IS NULL)
           OR (@TrendFrom IS NOT NULL AND @TrendFrom > @TrendTo)
            THROW 50400, N'Khoảng xu hướng không hợp lệ (cần cả trendFrom và trendTo, trendFrom không sau trendTo)', 1;

        DECLARE @S DATE = @SnapshotDate;
        IF @S IS NULL
            SET @S = (SELECT MAX(pp.SnapshotDate) FROM dbo.fact_PO_Pending pp);
        ELSE IF NOT EXISTS (SELECT 1 FROM dbo.fact_PO_Pending pp WHERE pp.SnapshotDate = @S)
            THROW 50404, N'Ngày chốt này không có bản PO Pending', 1;

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        -- Dòng PO Pending bản S sau lọc; dùng chung cho tập (2) và (3).
        SELECT pp.SnapshotDate, pp.DocType, pp.PONumber,
               pp.FactoryID, f.FactoryCode, f.FactoryName,
               pp.SupplierID, s.SupplierCode, s.SupplierName,
               pp.MaterialID, m.MaterialCode, m.MaterialName,
               pp.OrderedQtyKg, pp.ReceivedQtyKg, pp.RemainingQtyKg,
               pp.DeliveryDate, pp.LineStatus
        INTO #Po
        FROM dbo.fact_PO_Pending pp
        JOIN dbo.dim_Factory  f ON f.FactoryID  = pp.FactoryID
        JOIN dbo.dim_Supplier s ON s.SupplierID = pp.SupplierID
        JOIN dbo.dim_Material m ON m.MaterialID = pp.MaterialID
        WHERE pp.SnapshotDate = @S
          AND (@FactoryID  IS NULL OR pp.FactoryID  = @FactoryID)
          AND (@SupplierID IS NULL OR pp.SupplierID = @SupplierID)
          AND (@MaterialID IS NULL OR pp.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = pp.FactoryID))
          AND (@Pattern IS NULL
               OR pp.PONumber    LIKE @Pattern ESCAPE N'\'
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        -- (1)
        SELECT @S AS SnapshotDate;

        -- (2) dòng PO Pending bản S
        SELECT SnapshotDate, DocType, PONumber, FactoryID, FactoryCode, FactoryName,
               SupplierID, SupplierCode, SupplierName, MaterialID, MaterialCode, MaterialName,
               OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg, DeliveryDate, LineStatus
        FROM #Po
        ORDER BY PONumber, FactoryCode, MaterialCode, DeliveryDate;

        -- (3) kế hoạch giao sau S theo (PO, nhà máy, NL)
        SELECT p.PONumber, p.FactoryID, p.MaterialID, SUM(p.PlannedQtyKg) AS PlannedQtyKg
        FROM dbo.fact_Delivery_Plan p
        WHERE p.PONumber IS NOT NULL
          AND p.PlanDate > @S
          AND EXISTS (SELECT 1 FROM #Po po
                      WHERE po.PONumber = p.PONumber AND po.FactoryID = p.FactoryID AND po.MaterialID = p.MaterialID)
        GROUP BY p.PONumber, p.FactoryID, p.MaterialID
        ORDER BY p.PONumber, p.FactoryID, p.MaterialID;

        -- (4) xu hướng: tổng còn lại theo (ngày chốt, NCC)
        SELECT pp.SnapshotDate, pp.SupplierID, s.SupplierCode, s.SupplierName, SUM(pp.RemainingQtyKg) AS RemainingQtyKg
        FROM dbo.fact_PO_Pending pp
        JOIN dbo.dim_Supplier s ON s.SupplierID = pp.SupplierID
        JOIN dbo.dim_Material m ON m.MaterialID = pp.MaterialID
        WHERE @TrendFrom IS NOT NULL
          AND pp.SnapshotDate >= @TrendFrom AND pp.SnapshotDate <= @TrendTo
          AND (@FactoryID  IS NULL OR pp.FactoryID  = @FactoryID)
          AND (@SupplierID IS NULL OR pp.SupplierID = @SupplierID)
          AND (@MaterialID IS NULL OR pp.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = pp.FactoryID))
          AND (@Pattern IS NULL
               OR pp.PONumber    LIKE @Pattern ESCAPE N'\'
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\')
        GROUP BY pp.SnapshotDate, pp.SupplierID, s.SupplierCode, s.SupplierName
        ORDER BY pp.SnapshotDate, s.SupplierCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
