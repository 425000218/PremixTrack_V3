-- ============================================================================
-- usp_DeliveryPlan_GetWeek — lưới kế hoạch giao một tuần (Thứ 2 → CN) và phiếu nhận trong tuần (F07, US-SUP-06, US-LOC-01, US-VIE-03; BR-26, BR-26b).
-- Chỉ đọc, dữ liệu thô: ghép phiếu nhận vào dòng lưới, còn thiếu, tấn ↔ kg do domain (planRules, reconcile) làm ở Service (G3).
-- @OnlyUserID: tài khoản FACTORY chỉ thấy nhà máy được gán (sys_User_Factory); NULL = mọi nhà máy (PLANNER, ADMIN, VIEWER).
-- @WeekStart: Thứ 2 của tuần (Service kiểm 400 nếu không phải Thứ 2); SP lấy 7 ngày từ ngày này.
-- Ba tập kết quả:
--   1) LastUpdatedAt = MAX(UpdatedAt) của các dòng trong phạm vi LƯU (tuần, @FactoryID, @MaterialID, @OnlyUserID — KHÔNG kể @SupplierID, @Search)
--      để chống ghi đè lưới (Q-003 b): PUT gửi lại đúng giá trị này; tuần chưa có dòng nào → NULL.
--   2) Các dòng kế hoạch (lọc thêm NCC, tìm trên mã, tên NM / NL / NCC, số PO, ghi chú): PlanID, PlanDate, FactoryID, FactoryCode, MaterialID,
--      MaterialCode, MaterialName, SupplierID, SupplierCode, SupplierName, SupplierShortName, PONumber, Note, PlannedQtyKg, CreatedBy, CreatedAt, UpdatedAt.
--      Thứ tự: NM, NL, NCC, dòng có PO trước dòng không PO, PO, ghi chú, PlanID (domain rowsToGrid cần PlanID tăng trong cùng nhóm).
--   3) Phiếu nhận trong tuần của các cặp (NM, NL) đang có dòng ở tập 2: FactoryID, MaterialID, SupplierID, PONumber, PAGNumber, InventoryDate, ReceivedQtyKg.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DeliveryPlan_GetWeek
    @WeekStart  DATE,
    @FactoryID  INT = NULL,
    @MaterialID INT = NULL,
    @SupplierID INT = NULL,
    @Search     NVARCHAR(100) = NULL,
    @OnlyUserID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @WeekStart IS NULL
            THROW 50400, N'Thiếu tuần cần xem', 1;
        DECLARE @WeekEnd DATE = DATEADD(DAY, 6, @WeekStart);
        DECLARE @Text NVARCHAR(100) = NULLIF(LTRIM(RTRIM(@Search)), N'');

        -- Tập 1: mốc chống ghi đè theo phạm vi lưu.
        SELECT MAX(p.UpdatedAt) AS LastUpdatedAt
        FROM dbo.fact_Delivery_Plan p
        WHERE p.PlanDate BETWEEN @WeekStart AND @WeekEnd
          AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID));

        SELECT p.PlanID, p.PlanDate, p.FactoryID, f.FactoryCode, p.MaterialID, m.MaterialCode, m.MaterialName,
               p.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName AS SupplierShortName, p.PONumber, p.Note, p.PlannedQtyKg, p.CreatedBy, p.CreatedAt, p.UpdatedAt
        INTO #Rows
        FROM dbo.fact_Delivery_Plan p
        JOIN dbo.dim_Factory f ON f.FactoryID = p.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = p.MaterialID
        JOIN dbo.dim_Supplier s ON s.SupplierID = p.SupplierID
        WHERE p.PlanDate BETWEEN @WeekStart AND @WeekEnd
          AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
          AND (@SupplierID IS NULL OR p.SupplierID = @SupplierID)
          AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID))
          AND (@Text IS NULL OR CHARINDEX(@Text, f.FactoryCode) > 0 OR CHARINDEX(@Text, f.FactoryName) > 0
               OR CHARINDEX(@Text, m.MaterialCode) > 0 OR CHARINDEX(@Text, m.MaterialName) > 0
               OR CHARINDEX(@Text, s.SupplierCode) > 0 OR CHARINDEX(@Text, s.SupplierName) > 0 OR CHARINDEX(@Text, ISNULL(s.ShortName, N'')) > 0
               OR CHARINDEX(@Text, ISNULL(p.PONumber, N'')) > 0 OR CHARINDEX(@Text, ISNULL(p.Note, N'')) > 0);

        SELECT PlanID, CONVERT(NVARCHAR(10), PlanDate, 23) AS PlanDate, FactoryID, FactoryCode, MaterialID, MaterialCode, MaterialName,
               SupplierID, SupplierCode, SupplierName, SupplierShortName, PONumber, Note, PlannedQtyKg, CreatedBy, CreatedAt, UpdatedAt
        FROM #Rows
        ORDER BY FactoryCode, MaterialCode, SupplierCode, CASE WHEN PONumber IS NULL THEN 1 ELSE 0 END, PONumber, Note, PlanID;

        SELECT r.FactoryID, r.MaterialID, r.SupplierID, r.PONumber, r.PAGNumber, CONVERT(NVARCHAR(10), r.InventoryDate, 23) AS InventoryDate, r.ReceivedQtyKg
        FROM dbo.fact_PO_Receipt r
        WHERE r.InventoryDate BETWEEN @WeekStart AND @WeekEnd
          AND EXISTS (SELECT 1 FROM #Rows x WHERE x.FactoryID = r.FactoryID AND x.MaterialID = r.MaterialID)
        ORDER BY r.InventoryDate, r.ReceiptID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
