-- ============================================================================
-- usp_Position_LoadSnapshot — dữ liệu THÔ để tính vị thế tại ngày chốt @SnapshotDate (F04a, đặc tả 5.4, E.2), chỉ đọc.
-- Dùng cho bảng vị thế (mọi cặp trong phạm vi), chi tiết cặp (truyền @FactoryID + @MaterialID) và về sau cho F05, F07, F08.
-- SP KHÔNG tính tồn khả dụng, DOI, mức, tiêu hao/ngày, tuổi PO, ngưỡng hiệu lực (G3, DEC-04): chỉ chọn dòng đúng điều kiện
-- của quy tắc (BR-04, BR-16, BR-20) và trả từng dòng; cộng dồn, công thức, mức ở domain/calculatePosition.ts.
-- Lọc: @FactoryID, @MaterialID (NULL = tất cả); @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó (phạm vi ASSIGNED,
-- G5, cùng mẫu usp_Transfer_List). Lớp Service vẫn kiểm lại quyền theo nhà máy.
-- Cặp trong kết quả: dim_Factory_Material đang theo dõi (IsTracked = 1) và còn dùng (IsActive = 1), nhà máy và NL còn dùng.
-- Bước 12 (F04b) mở rộng: tập 1 thêm 3 tham số BR-49 → BR-51; tập 3 lùi ngày đầu về đầu tháng của (C − UnusedStockDays) khi cần để
-- domain/stockFlags.ts đếm được ngày chạy máy trong N ngày; thêm tập 12. Vẫn chỉ trả dữ liệu thô, không tính cờ (G3).
-- Chọn dự báo (TASK-du-bao-chot, BR-55 thay BR-14; PR-A): dự báo của cặp do domain/forecastSelection.ts chọn từ tập 13 → 15 (mặc định,
-- file chốt do người dùng chọn, giới hạn <= C). Hai cột chuyển tiếp ForecastQtyKg, ForecastVersionDate (BR-14 cũ) ở tập 2 và phép
-- OUTER APPLY chọn version đã BỎ (FC-DROP-OLD-COLS) vì mã trên production không còn đọc chúng.
-- Trả 17 tập kết quả, THEO THỨ TỰ NÀY (repository đọc theo vị trí):
--   1 Config        : một dòng cfg_System (ConfigID = 1), gồm UnusedStockDays, ReorderCoverDays, UsageDeviationPct
--   2 Pairs         : mỗi cặp một dòng + SOH tại C (NULL nếu không có dòng On Hand, BR-15c), ghi đè ngưỡng cfg_Stock_Threshold, BagKg
--   3 Movement      : Wip Issue MTD các ngày chốt từ ngày 1 tháng trước (hoặc đầu tháng của C − UnusedStockDays nếu sớm hơn) đến C
--                     (BR-06, BR-06b, BR-07, BR-49)
--   4 DemandOverride: dòng nhu cầu sửa tay của tháng C có EffectiveDate <= C (BR-05b; domain chọn dòng áp dụng)
--   5 Blocks        : lệnh chặn hiệu lực tại C (BR-04): StartDate <= C và (EndDate rỗng hoặc > C)
--   6 Transit       : TO đến nhà máy đang đi đường tại C (BR-20): khác Created, ShippedDate <= C, chưa nhận hoặc nhận sau C
--   7 PoLines       : dòng PO Pending ĐÚNG BẢN ngày C còn lại > 0 (BR-19, BR-19b); DeliveryDate là ngày tạo PO (BR-19c)
--   8 ReceiptsAfter : phiếu nhận có ngày nhận sau C (BR-16, chỉ hiển thị)
--   9 PoBatch       : một dòng PoBatchCount = số lần nạp PO_PENDING của ngày C (0 → chưa nạp, cờ MISSING_PO_PENDING)
--  10 DeliveryPlans : kế hoạch giao có PlanDate > C (BR-34; dùng cho dự phóng ở bước 13, không vào DOI hay mức)
--  11 LastSupplier  : NCC của dòng PO Pending gần nhất tính đến C của từng cặp, kèm LeadTimeDays (BR-34a; dùng ở bước 13)
--  12 MovementCoverage: một dòng MovementFirstDate = ngày chốt sớm nhất đã nạp file Movement (NULL: chưa nạp; BR-49 "chưa đủ dữ liệu")
--  13 ForecastVersions : (FactoryID, VersionDate) có ít nhất một dòng dự báo của nhà máy trong tháng của C, VersionDate <= C (BR-55)
--  14 ForecastRows     : dòng dự báo (FactoryID, MaterialID, VersionDate, ForecastQtyKg) của cặp trong phạm vi, tháng của C, VersionDate <= C
--  15 ForecastSelections: dòng chọn file chốt (SelectionID, FactoryID, VersionDate hoặc NULL = về mặc định, EffectiveDate) của tháng C, EffectiveDate <= C (BR-57)
--  16 TransferInbound  : (FactoryID, MaterialID, SentQtyKg) = tổng kg đề nghị điều chuyển SENT ĐẾN từng cặp trong phạm vi (F09, BR-62;
--                        chỉ cặp có đề nghị SENT, không có dòng thì tổng = 0). THÊM Ở CUỐI nên mã đọc 15 tập đầu theo vị trí vẫn chạy;
--                        domain gợi ý mua trừ số này ở TASK-TR-API. SP chỉ cộng, không trừ vào gợi ý (G3).
--  17 PlannedTransfers : (TransferNumber, FromFactoryID, ToFactoryID, MaterialID, TransferQtyKg, PlannedShipDate) của TO Created gắn đề nghị MATCHED có ngày xuất
--                        dự kiến (F09, BR-69), khi nhà máy cho HOẶC nhà máy nhận thuộc cặp trong phạm vi; không lọc theo ngày chốt (Q-117 d). THÊM Ở CUỐI nên mã
--                        đọc 16 tập đầu theo vị trí vẫn chạy. Ngày về P + L và các biên Q-117 tính ở domain/projectStock.ts, không tính ở đây (G3).
-- LeadTimeDays giữ nguyên NULL, mặc định lead time do domain quyết định.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Position_LoadSnapshot
    @SnapshotDate DATE,
    @FactoryID    INT = NULL,
    @MaterialID   INT = NULL,
    @OnlyUserID   INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @MonthStart DATE = DATEFROMPARTS(YEAR(@SnapshotDate), MONTH(@SnapshotDate), 1);
        DECLARE @PrevMonthStart DATE = DATEADD(MONTH, -1, @MonthStart);
        -- BR-49: Movement cần phủ đến đầu tháng của (C − N) để ngày đầu cửa sổ có ngày chốt liền trước cùng tháng.
        DECLARE @UnusedStockDays INT = (SELECT UnusedStockDays FROM dbo.cfg_System WHERE ConfigID = 1);
        DECLARE @WindowStart DATE = DATEADD(DAY, -ISNULL(@UnusedStockDays, 0), @SnapshotDate);
        DECLARE @WindowMonthStart DATE = DATEFROMPARTS(YEAR(@WindowStart), MONTH(@WindowStart), 1);
        DECLARE @MovementFrom DATE = CASE WHEN @WindowMonthStart < @PrevMonthStart THEN @WindowMonthStart ELSE @PrevMonthStart END;

        -- Cặp trong phạm vi: mọi tập kết quả sau đều nối vào bảng này.
        SELECT fm.FactoryID, fm.MaterialID
        INTO #Pairs
        FROM dbo.dim_Factory_Material fm
        JOIN dbo.dim_Factory  f ON f.FactoryID  = fm.FactoryID  AND f.IsActive = 1
        JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID AND m.IsActive = 1
        WHERE fm.IsTracked = 1
          AND fm.IsActive = 1
          AND (@FactoryID  IS NULL OR fm.FactoryID  = @FactoryID)
          AND (@MaterialID IS NULL OR fm.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = fm.FactoryID));
        CREATE UNIQUE CLUSTERED INDEX IX_Pairs ON #Pairs (FactoryID, MaterialID);

        -- 1. Config
        SELECT StandardMonthDays, CriticalDays, WarningDays, OverstockDays, OverstockDaysLowUsage, LowUsageKgPerMonth,
               MinActiveDays, ActualWindowDays, PoLateMonths, PoAgeReference, DeliveryDays, BulkDeliveryKg,
               UnusedStockDays, ReorderCoverDays, UsageDeviationPct
        FROM dbo.cfg_System
        WHERE ConfigID = 1;

        -- 2. Pairs
        SELECT p.FactoryID, f.FactoryCode, f.FactoryName,
               p.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup, m.BagKg,
               s.SohQtyKg,
               CASE WHEN t.ThresholdID IS NULL THEN 0 ELSE 1 END AS HasThreshold,
               t.WarningDays AS OverrideWarningDays, t.OverstockDays AS OverrideOverstockDays,
               t.SafetyDays, t.DeliveryDays AS PairDeliveryDays, t.DeliveryQtyKg AS PairDeliveryQtyKg
        FROM #Pairs p
        JOIN dbo.dim_Factory  f ON f.FactoryID  = p.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = p.MaterialID
        LEFT JOIN dbo.fact_Inventory_SOH s
               ON s.SnapshotDate = @SnapshotDate AND s.FactoryID = p.FactoryID AND s.MaterialID = p.MaterialID
        LEFT JOIN dbo.cfg_Stock_Threshold t
               ON t.FactoryID = p.FactoryID AND t.MaterialID = p.MaterialID
        ORDER BY f.FactoryCode, m.MaterialCode;

        -- 3. Movement
        SELECT v.FactoryID, v.MaterialID, v.SnapshotDate, v.WipIssueQtyKg
        FROM #Pairs p
        JOIN dbo.fact_Inventory_Movement v ON v.FactoryID = p.FactoryID AND v.MaterialID = p.MaterialID
        WHERE v.SnapshotDate >= @MovementFrom AND v.SnapshotDate <= @SnapshotDate;

        -- 4. DemandOverride
        SELECT o.OverrideID, o.FactoryID, o.MaterialID, o.PeriodMonth, o.EffectiveDate, o.DemandQtyKg, o.Reason,
               u.Username AS CreatedByName, o.CreatedAt
        FROM #Pairs p
        JOIN dbo.fact_Demand_Override o ON o.FactoryID = p.FactoryID AND o.MaterialID = p.MaterialID
        JOIN dbo.sys_User u ON u.UserID = o.CreatedBy
        WHERE o.PeriodMonth = @MonthStart AND o.EffectiveDate <= @SnapshotDate;

        -- 5. Blocks
        SELECT b.BlockID, b.FactoryID, b.MaterialID, b.BlockedQtyKg, b.Reason, b.StartDate, b.EndDate
        FROM #Pairs p
        JOIN dbo.fact_Inventory_Block b ON b.FactoryID = p.FactoryID AND b.MaterialID = p.MaterialID
        WHERE b.StartDate <= @SnapshotDate AND (b.EndDate IS NULL OR b.EndDate > @SnapshotDate)
        ORDER BY b.StartDate, b.BlockID;

        -- 6. Transit
        SELECT t.TransferID, t.TransferNumber, t.ToFactoryID AS FactoryID, t.MaterialID,
               ff.FactoryCode AS FromFactoryCode, t.TransferStatus, t.ShippedDate, t.ShippedQtyKg
        FROM #Pairs p
        JOIN dbo.fact_Internal_Transfer t ON t.ToFactoryID = p.FactoryID AND t.MaterialID = p.MaterialID
        JOIN dbo.dim_Factory ff ON ff.FactoryID = t.FromFactoryID
        WHERE t.TransferStatus <> N'Created'
          AND t.ShippedDate <= @SnapshotDate
          AND (t.ReceivedDate IS NULL OR t.ReceivedDate > @SnapshotDate)
        ORDER BY t.ShippedDate, t.TransferNumber;

        -- 7. PoLines
        -- Cũ trước = FIFO; dòng không ghi ngày tạo xếp cuối.
        SELECT l.FactoryID, l.MaterialID, l.PONumber, l.RemainingQtyKg, l.DeliveryDate AS CreatedDate, l.LineStatus,
               l.SupplierID, s.SupplierCode, s.SupplierName
        FROM #Pairs p
        JOIN dbo.fact_PO_Pending l ON l.FactoryID = p.FactoryID AND l.MaterialID = p.MaterialID
        JOIN dbo.dim_Supplier s ON s.SupplierID = l.SupplierID
        WHERE l.SnapshotDate = @SnapshotDate AND l.RemainingQtyKg > 0
        ORDER BY CASE WHEN l.DeliveryDate IS NULL THEN 1 ELSE 0 END, l.DeliveryDate, l.PONumber;

        -- 8. ReceiptsAfter
        SELECT r.ReceiptNumber, r.PONumber, r.FactoryID, r.MaterialID, r.InventoryDate, r.ReceivedQtyKg
        FROM #Pairs p
        JOIN dbo.fact_PO_Receipt r ON r.FactoryID = p.FactoryID AND r.MaterialID = p.MaterialID
        WHERE r.InventoryDate > @SnapshotDate
        ORDER BY r.InventoryDate, r.ReceiptNumber;

        -- 9. PoBatch
        SELECT COUNT(*) AS PoBatchCount
        FROM dbo.sys_Import_Batch
        WHERE BatchType = N'PO_PENDING' AND SnapshotDate = @SnapshotDate;

        -- 10. DeliveryPlans
        SELECT d.FactoryID, d.MaterialID, d.PlanDate, d.PONumber, d.SupplierID, d.PlannedQtyKg
        FROM #Pairs p
        JOIN dbo.fact_Delivery_Plan d ON d.FactoryID = p.FactoryID AND d.MaterialID = p.MaterialID
        WHERE d.PlanDate > @SnapshotDate;

        -- 11. LastSupplier
        SELECT x.FactoryID, x.MaterialID, x.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName AS SupplierShortName, s.LeadTimeDays
        FROM (
            SELECT l.FactoryID, l.MaterialID, l.SupplierID,
                   ROW_NUMBER() OVER (PARTITION BY l.FactoryID, l.MaterialID
                                      ORDER BY l.SnapshotDate DESC, l.DeliveryDate DESC, l.PONumber) AS rn
            FROM #Pairs p
            JOIN dbo.fact_PO_Pending l ON l.FactoryID = p.FactoryID AND l.MaterialID = p.MaterialID
            WHERE l.SnapshotDate <= @SnapshotDate
        ) x
        JOIN dbo.dim_Supplier s ON s.SupplierID = x.SupplierID
        WHERE x.rn = 1;

        -- 12. MovementCoverage
        SELECT MIN(SnapshotDate) AS MovementFirstDate
        FROM dbo.sys_Import_Batch
        WHERE BatchType = N'MOVEMENT';

        -- 13. ForecastVersions
        SELECT DISTINCT d.FactoryID, d.VersionDate
        FROM dbo.fact_Demand_Forecast d
        WHERE d.PeriodMonth = @MonthStart AND d.VersionDate <= @SnapshotDate
          AND d.FactoryID IN (SELECT FactoryID FROM #Pairs);

        -- 14. ForecastRows
        SELECT d.FactoryID, d.MaterialID, d.VersionDate, d.ForecastQtyKg
        FROM #Pairs p
        JOIN dbo.fact_Demand_Forecast d ON d.FactoryID = p.FactoryID AND d.MaterialID = p.MaterialID
        WHERE d.PeriodMonth = @MonthStart AND d.VersionDate <= @SnapshotDate;

        -- 15. ForecastSelections
        SELECT s.SelectionID, s.FactoryID, s.VersionDate, s.EffectiveDate
        FROM dbo.cfg_Forecast_Selection s
        WHERE s.PeriodMonth = @MonthStart AND s.EffectiveDate <= @SnapshotDate
          AND s.FactoryID IN (SELECT FactoryID FROM #Pairs);

        -- 16. TransferInbound
        SELECT r.ToFactoryID AS FactoryID, r.MaterialID, SUM(r.RequestedQtyKg) AS SentQtyKg
        FROM #Pairs p
        JOIN dbo.fact_Transfer_Request r ON r.ToFactoryID = p.FactoryID AND r.MaterialID = p.MaterialID
        WHERE r.RequestStatus = N'SENT'
        GROUP BY r.ToFactoryID, r.MaterialID;

        -- 17. PlannedTransfers
        SELECT t.TransferNumber, t.FromFactoryID, t.ToFactoryID, t.MaterialID, t.TransferQtyKg, r.PlannedShipDate
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.fact_Internal_Transfer t ON t.TransferNumber = r.MatchedTransferNumber AND t.MaterialID = r.MaterialID
        WHERE r.RequestStatus = N'MATCHED'
          AND r.PlannedShipDate IS NOT NULL
          AND t.TransferStatus = N'Created'
          AND EXISTS (SELECT 1 FROM #Pairs p
                      WHERE p.MaterialID = t.MaterialID AND p.FactoryID IN (t.FromFactoryID, t.ToFactoryID))
        ORDER BY r.PlannedShipDate, t.TransferNumber;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
