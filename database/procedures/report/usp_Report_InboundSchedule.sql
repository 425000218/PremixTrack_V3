-- ============================================================================
-- usp_Report_InboundSchedule — báo cáo R1 "Lịch nhập" của F10 (M15 mục 4; US-RPT-01, BR-74, BR-75, BR-76), chỉ đọc.
-- SP chỉ lọc và cộng thô theo ngày (SUM cùng ngày, cùng khóa); đặt ngày dự kiến (max(ngày xuất + L, C+1)...), gom tuần/tháng,
-- tính chênh, tổng đều ở domain inboundSchedule.ts (G3). SP không tự lấy "hôm nay" (G9): C là ngày chốt của dữ liệu.
-- Tham số: @From, @To (gồm hai đầu, bắt buộc, From <= To), @FactoryID, @MaterialID, @SupplierID, @SourceType ('SUPPLIER' | 'INTERNAL'),
-- @Search, @OnlyUserID. Sai khoảng hoặc @SourceType lạ -> THROW 50400 (service đã kiểm trước, đây là lớp phòng thủ).
-- Phạm vi nhà máy (BR-75, G5): @OnlyUserID khác NULL -> dòng NCC chỉ của nhà máy gán; dòng TO và đề nghị có nhà máy xuất HOẶC nhận
-- thuộc nhà máy gán (cùng mẫu usp_Transfer_List); mã, tên nhà máy bên kia vẫn trả (BR-45).
-- @FactoryID: dòng NCC của nhà máy đó; dòng TO, đề nghị có nhà máy đó là bên xuất hoặc bên nhận.
-- @SupplierID: chỉ có nghĩa với dòng NCC, nên khác NULL thì không trả dòng nội bộ (TO, đề nghị). @SourceType = 'SUPPLIER' bỏ dòng nội bộ,
-- 'INTERNAL' bỏ dòng NCC. Ô PO còn lại (tập 6) không bị @SourceType, @Search chi phối.
-- Tìm (thoát %, _, [ như usp_TransferRequest_List): dòng NCC theo mã, tên NCC; dòng nội bộ theo mã, tên nhà máy bên kia (khi có @FactoryID
-- thì bên không phải @FactoryID; khi không có thì cả hai bên).
-- TO "bản mới nhất" (BR-19a): UQ_TO_Key (TransferNumber, MaterialID) chỉ cho một dòng mỗi cặp nên nạp lại đã cập nhật tại chỗ; không cần chọn bản.
-- Trả SÁU tập kết quả:
--   (1) SnapshotDate: ngày chốt C mới nhất (lần nạp bộ 5 file; không tính MASTER); NULL nếu chưa nạp gì.
--   (2) Kế hoạch giao theo (PlanDate, nhà máy, NCC) trong khoảng: PlannedQtyKg.
--   (3) Phiếu nhận theo (InventoryDate, nhà máy, NCC) trong khoảng và ngày <= C: ReceivedQtyKg.
--   (4) Dòng TO liên quan: đã nhận trong khoảng, đã xuất trong khoảng, đã xuất chưa nhận đến C (mọi ngày), Created có ngày xuất dự kiến
--       (PlannedShipDate của đề nghị MATCHED nối qua MatchedTransferNumber, BR-69).
--   (5) Đề nghị điều chuyển SENT (mọi ngày cần).
--   (6) Tổng RemainingQtyKg bản PO Pending ngày C theo nhà máy.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_InboundSchedule
    @From        DATE          = NULL,
    @To          DATE          = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @SupplierID  INT           = NULL,
    @SourceType  NVARCHAR(10)  = NULL,
    @Search      NVARCHAR(100) = NULL,
    @OnlyUserID  INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @From IS NULL OR @To IS NULL OR @From > @To
            THROW 50400, N'Khoảng ngày không hợp lệ (cần from và to, from không sau to)', 1;
        IF @SourceType IS NOT NULL AND @SourceType NOT IN (N'SUPPLIER', N'INTERNAL')
            THROW 50400, N'sourceType phải là SUPPLIER hoặc INTERNAL', 1;

        DECLARE @SnapshotDate DATE = (
            SELECT MAX(b.SnapshotDate) FROM dbo.sys_Import_Batch b
            WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'));

        DECLARE @WithSupplier BIT = CASE WHEN @SourceType IS NULL OR @SourceType = N'SUPPLIER' THEN 1 ELSE 0 END;
        DECLARE @WithInternal BIT = CASE WHEN (@SourceType IS NULL OR @SourceType = N'INTERNAL') AND @SupplierID IS NULL THEN 1 ELSE 0 END;

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        -- (1)
        SELECT @SnapshotDate AS SnapshotDate;

        -- (2) kế hoạch giao
        SELECT p.PlanDate, p.FactoryID, f.FactoryCode, f.FactoryName,
               p.SupplierID, s.SupplierCode, s.SupplierName,
               SUM(p.PlannedQtyKg) AS PlannedQtyKg
        FROM dbo.fact_Delivery_Plan p
        JOIN dbo.dim_Factory  f ON f.FactoryID  = p.FactoryID
        JOIN dbo.dim_Supplier s ON s.SupplierID = p.SupplierID
        WHERE @WithSupplier = 1
          AND p.PlanDate >= @From AND p.PlanDate <= @To
          AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
          AND (@SupplierID IS NULL OR p.SupplierID = @SupplierID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID))
          AND (@Pattern IS NULL
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\')
        GROUP BY p.PlanDate, p.FactoryID, f.FactoryCode, f.FactoryName, p.SupplierID, s.SupplierCode, s.SupplierName
        ORDER BY p.PlanDate, f.FactoryCode, s.SupplierCode;

        -- (3) phiếu nhận (mọi phiếu, ngày <= C)
        SELECT r.InventoryDate, r.FactoryID, f.FactoryCode, f.FactoryName,
               r.SupplierID, s.SupplierCode, s.SupplierName,
               SUM(r.ReceivedQtyKg) AS ReceivedQtyKg
        FROM dbo.fact_PO_Receipt r
        JOIN dbo.dim_Factory  f ON f.FactoryID  = r.FactoryID
        JOIN dbo.dim_Supplier s ON s.SupplierID = r.SupplierID
        WHERE @WithSupplier = 1
          AND r.InventoryDate >= @From AND r.InventoryDate <= @To
          AND r.InventoryDate <= @SnapshotDate
          AND (@FactoryID IS NULL OR r.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR r.MaterialID = @MaterialID)
          AND (@SupplierID IS NULL OR r.SupplierID = @SupplierID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = r.FactoryID))
          AND (@Pattern IS NULL
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\')
        GROUP BY r.InventoryDate, r.FactoryID, f.FactoryCode, f.FactoryName, r.SupplierID, s.SupplierCode, s.SupplierName
        ORDER BY r.InventoryDate, f.FactoryCode, s.SupplierCode;

        -- (4) dòng TO liên quan
        SELECT t.TransferNumber, t.MaterialID,
               t.FromFactoryID, ff.FactoryCode AS FromFactoryCode, ff.FactoryName AS FromFactoryName,
               t.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,   ft.FactoryName AS ToFactoryName,
               t.TransferStatus, t.ShippedDate, t.ReceivedDate,
               t.TransferQtyKg, t.ShippedQtyKg, t.ReceivedQtyKg,
               q.PlannedShipDate
        FROM dbo.fact_Internal_Transfer t
        JOIN dbo.dim_Factory ff ON ff.FactoryID = t.FromFactoryID
        JOIN dbo.dim_Factory ft ON ft.FactoryID = t.ToFactoryID
        LEFT JOIN dbo.fact_Transfer_Request q
               ON q.MatchedTransferNumber = t.TransferNumber
              AND q.MaterialID = t.MaterialID
              AND q.RequestStatus = N'MATCHED'
        WHERE @WithInternal = 1
          AND (   (t.ReceivedDate IS NOT NULL AND t.ReceivedDate >= @From AND t.ReceivedDate <= @To)
               OR (t.ShippedDate  IS NOT NULL AND t.ShippedDate  >= @From AND t.ShippedDate  <= @To)
               OR (t.TransferStatus <> N'Created' AND t.ShippedDate <= @SnapshotDate
                   AND (t.ReceivedDate IS NULL OR t.ReceivedDate > @SnapshotDate))
               OR (t.TransferStatus = N'Created' AND q.PlannedShipDate IS NOT NULL))
          AND (@FactoryID IS NULL OR t.FromFactoryID = @FactoryID OR t.ToFactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR t.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND (uf.FactoryID = t.FromFactoryID OR uf.FactoryID = t.ToFactoryID)))
          AND (@Pattern IS NULL
               OR ((ff.FactoryCode LIKE @Pattern ESCAPE N'\' OR ff.FactoryName LIKE @Pattern ESCAPE N'\')
                   AND (@FactoryID IS NULL OR t.FromFactoryID <> @FactoryID))
               OR ((ft.FactoryCode LIKE @Pattern ESCAPE N'\' OR ft.FactoryName LIKE @Pattern ESCAPE N'\')
                   AND (@FactoryID IS NULL OR t.ToFactoryID <> @FactoryID)))
        ORDER BY t.TransferNumber, t.MaterialID;

        -- (5) đề nghị điều chuyển SENT
        SELECT r.RequestCode, r.MaterialID,
               r.FromFactoryID, ff.FactoryCode AS FromFactoryCode, ff.FactoryName AS FromFactoryName,
               r.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,   ft.FactoryName AS ToFactoryName,
               r.RequestedQtyKg, r.NeedByDate
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.dim_Factory ff ON ff.FactoryID = r.FromFactoryID
        JOIN dbo.dim_Factory ft ON ft.FactoryID = r.ToFactoryID
        WHERE @WithInternal = 1
          AND r.RequestStatus = N'SENT'
          AND (@FactoryID IS NULL OR r.FromFactoryID = @FactoryID OR r.ToFactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR r.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND (uf.FactoryID = r.FromFactoryID OR uf.FactoryID = r.ToFactoryID)))
          AND (@Pattern IS NULL
               OR ((ff.FactoryCode LIKE @Pattern ESCAPE N'\' OR ff.FactoryName LIKE @Pattern ESCAPE N'\')
                   AND (@FactoryID IS NULL OR r.FromFactoryID <> @FactoryID))
               OR ((ft.FactoryCode LIKE @Pattern ESCAPE N'\' OR ft.FactoryName LIKE @Pattern ESCAPE N'\')
                   AND (@FactoryID IS NULL OR r.ToFactoryID <> @FactoryID)))
        ORDER BY r.RequestCode;

        -- (6) PO còn lại bản ngày C theo nhà máy
        SELECT pp.FactoryID, f.FactoryCode, f.FactoryName, SUM(pp.RemainingQtyKg) AS RemainingQtyKg
        FROM dbo.fact_PO_Pending pp
        JOIN dbo.dim_Factory f ON f.FactoryID = pp.FactoryID
        WHERE pp.SnapshotDate = @SnapshotDate
          AND (@FactoryID IS NULL OR pp.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR pp.MaterialID = @MaterialID)
          AND (@SupplierID IS NULL OR pp.SupplierID = @SupplierID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = pp.FactoryID))
        GROUP BY pp.FactoryID, f.FactoryCode, f.FactoryName
        ORDER BY f.FactoryCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
