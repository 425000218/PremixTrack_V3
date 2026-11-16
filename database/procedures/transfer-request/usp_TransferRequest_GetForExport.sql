-- ============================================================================
-- usp_TransferRequest_GetForExport — lấy các đề nghị điều chuyển đã chọn để xuất Excel, chỉ đọc (F09, US-SUP-13; BR-63, BR-66, AC-SUP-13.6).
-- @Ids là danh sách TransferRequestID (dbo.IdList). Trả dữ liệu thô theo mã đề nghị tăng dần: mã, ngày tạo, nhà máy cho, nhà máy nhận,
-- NL (mã, tên), kg, ngày cần, trạng thái, số TO đã khớp. File xlsx dựng ở ứng dụng (đặc tả E.2: ô số, ô ngày, chống công thức);
-- nhật ký xuất ghi ở Service nếu cần. Phạm vi nhà máy (G5, BR-66): @OnlyUserID khác NULL → chỉ đề nghị có nhà máy cho HOẶC nhà máy nhận
-- thuộc nhà máy gán cho tài khoản đó; Service so số dòng nhận về với số id gửi lên để báo 404 / 403 khi thiếu.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_GetForExport
    @Ids        dbo.IdList READONLY,
    @OnlyUserID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT r.TransferRequestID, r.RequestCode, r.RequestDate,
               r.FromFactoryID, ff.FactoryCode AS FromFactoryCode, ff.FactoryName AS FromFactoryName,
               r.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,   ft.FactoryName AS ToFactoryName,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.RequestedQtyKg, r.NeedByDate, r.RequestStatus, r.MatchedTransferNumber,
               cu.Username AS CreatedByName, r.CreatedAt
        FROM @Ids i
        JOIN dbo.fact_Transfer_Request r ON r.TransferRequestID = i.Id
        JOIN dbo.dim_Factory  ff ON ff.FactoryID  = r.FromFactoryID
        JOIN dbo.dim_Factory  ft ON ft.FactoryID  = r.ToFactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID  = r.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID     = r.CreatedBy
        WHERE @OnlyUserID IS NULL OR EXISTS (
            SELECT 1 FROM dbo.sys_User_Factory uf
            WHERE uf.UserID = @OnlyUserID AND (uf.FactoryID = r.FromFactoryID OR uf.FactoryID = r.ToFactoryID))
        ORDER BY r.RequestCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
