-- ============================================================================
-- usp_PurchaseRequest_GetForExport — lấy các đề nghị đã chọn để xuất Excel, chỉ đọc (F08, US-SUP-07; BR-27, đặc tả 5.8).
-- @Ids là danh sách RequestID (dbo.IdList). Trả dữ liệu thô theo mã đề nghị tăng dần: mã, nhà máy, NL, NCC, kg, ngày cần, trạng thái.
-- File xlsx dựng ở ứng dụng (đặc tả E.2); nhật ký xuất ghi ở Service. Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy
-- gán cho tài khoản đó; Service so số dòng nhận về với số mã gửi lên để báo 404 khi thiếu.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseRequest_GetForExport
    @Ids        dbo.IdList READONLY,
    @OnlyUserID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT r.RequestID, r.RequestCode, r.RequestDate, r.FactoryID, f.FactoryCode, f.FactoryName,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName AS SupplierShortName,
               r.RequestedQtyKg, r.NeedByDate, r.RequestStatus, r.MatchedPONumber,
               cu.Username AS CreatedByName, r.CreatedAt
        FROM @Ids i
        JOIN dbo.fact_Purchase_Request r ON r.RequestID = i.Id
        JOIN dbo.dim_Factory  f  ON f.FactoryID  = r.FactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = r.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID    = r.CreatedBy
        LEFT JOIN dbo.dim_Supplier s ON s.SupplierID = r.SupplierID
        WHERE @OnlyUserID IS NULL OR EXISTS (
            SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = r.FactoryID)
        ORDER BY r.RequestCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
