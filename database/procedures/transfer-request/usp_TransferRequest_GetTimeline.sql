-- ============================================================================
-- usp_TransferRequest_GetTimeline — dữ liệu thô của dòng thời gian một đề nghị điều chuyển, chỉ đọc (F09, US-SUP-14; AC-SUP-14.25, AC-SUP-14.26, Q-114).
-- Trả BA tập kết quả, THEO THỨ TỰ NÀY:
--   1 Request : một dòng đề nghị, gồm hai nhà máy để Service kiểm phạm vi BR-66
--   2 Audit   : dòng nhật ký 'transfer-request.*' của đề nghị, cũ trước. KHÔNG trả IpAddress; Detail chỉ để domain lấy mã lỗi, API không trả cột này (Q-114)
--   3 Transfers: dòng TO đã gắn đề nghị (đề nghị chưa có số TO thì rỗng)
-- Không có đề nghị → 50404. Dựng sáu bước và dịch mã lỗi ở domain (G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_GetTimeline
    @TransferRequestID INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM dbo.fact_Transfer_Request r WHERE r.TransferRequestID = @TransferRequestID)
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;

        -- 1. Request
        SELECT r.TransferRequestID, r.RequestCode, r.RequestDate,
               r.FromFactoryID, ff.FactoryCode AS FromFactoryCode,
               r.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.RequestedQtyKg, r.NeedByDate, r.RequestStatus, r.MatchedTransferNumber, r.PlannedShipDate,
               cu.Username AS CreatedByName, r.CreatedAt
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.dim_Factory  ff ON ff.FactoryID = r.FromFactoryID
        JOIN dbo.dim_Factory  ft ON ft.FactoryID = r.ToFactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = r.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID    = r.CreatedBy
        WHERE r.TransferRequestID = @TransferRequestID;

        -- 2. Audit
        DECLARE @Key NVARCHAR(100) = CAST(@TransferRequestID AS NVARCHAR(100));
        SELECT a.AuditID, a.OccurredAt, a.Username, a.Action, a.Result, a.Detail
        FROM dbo.sys_Audit_Log a
        WHERE a.EntityType = N'fact_Transfer_Request'
          AND a.EntityKey = @Key
          AND a.Action LIKE N'transfer-request.%'
        ORDER BY a.AuditID ASC;

        -- 3. Transfers
        SELECT t.TransferNumber, t.MaterialID, t.TransferStatus, t.ShippedDate, t.ReceivedDate,
               t.TransferQtyKg, t.ShippedQtyKg, t.ReceivedQtyKg
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.fact_Internal_Transfer t ON t.TransferNumber = r.MatchedTransferNumber AND t.MaterialID = r.MaterialID
        WHERE r.TransferRequestID = @TransferRequestID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
