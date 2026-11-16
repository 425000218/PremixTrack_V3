-- ============================================================================
-- usp_TransferRequest_ListMatchCandidates — dòng TO thật có thể khớp một đề nghị điều chuyển, chỉ đọc (F09, US-SUP-13; BR-65, AC-SUP-13.7).
-- Chọn dòng fact_Internal_Transfer thỏa BR-65: CÙNG nguyên liệu, CÙNG kho đi (FromFactoryID), CÙNG kho đến (ToFactoryID) với đề nghị; lần nạp
-- ghi dòng TO đó (sys_Import_Batch.SnapshotDate) có ngày chốt ≥ ngày tạo đề nghị; số TO CHƯA gắn với đề nghị MATCHED nào (UX_TrReq_MatchedTO).
-- Chỉ GỢI Ý: người dùng xác nhận qua usp_TransferRequest_ChangeStatus mới đổi MATCHED. Bảng TO không có ghi chú nên không khớp bằng mã (Q-080).
-- Điều kiện trên là chọn dòng theo khóa (như usp_Position_LoadSnapshot chọn dòng theo quy tắc), SP KHÔNG tính gì (G3); domain có thể lọc lại và xếp thứ tự.
-- Một dòng mỗi (TransferNumber, MaterialID), theo ngày chốt của lần nạp mới trước, rồi số TO. Phạm vi nhà máy (G5, BR-66) do Service kiểm
-- đề nghị trước khi gọi (nạp bằng usp_TransferRequest_List); SP này chỉ nhận id.
-- Không có đề nghị → 50404.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_ListMatchCandidates
    @TransferRequestID INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @RequestDate DATE, @FromFactoryID INT, @ToFactoryID INT, @MaterialID INT;
        SELECT @RequestDate = r.RequestDate, @FromFactoryID = r.FromFactoryID, @ToFactoryID = r.ToFactoryID, @MaterialID = r.MaterialID
        FROM dbo.fact_Transfer_Request r
        WHERE r.TransferRequestID = @TransferRequestID;

        IF @RequestDate IS NULL
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;

        SELECT t.TransferID, t.TransferNumber, t.MaterialID, m.MaterialCode, m.MaterialName,
               t.FromFactoryID, ff.FactoryCode AS FromFactoryCode,
               t.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,
               t.TransferStatus, t.ShippedDate, t.ReceivedDate,
               t.TransferQtyKg, t.ShippedQtyKg, t.ReceivedQtyKg,
               t.BatchID, b.SnapshotDate AS BatchSnapshotDate, b.ImportedAt AS BatchImportedAt
        FROM dbo.fact_Internal_Transfer t
        JOIN dbo.sys_Import_Batch b ON b.BatchID = t.BatchID
        JOIN dbo.dim_Material m  ON m.MaterialID = t.MaterialID
        JOIN dbo.dim_Factory  ff ON ff.FactoryID = t.FromFactoryID
        JOIN dbo.dim_Factory  ft ON ft.FactoryID = t.ToFactoryID
        WHERE t.MaterialID    = @MaterialID
          AND t.FromFactoryID = @FromFactoryID
          AND t.ToFactoryID   = @ToFactoryID
          AND b.SnapshotDate >= @RequestDate
          AND NOT EXISTS (
                SELECT 1 FROM dbo.fact_Transfer_Request x
                WHERE x.RequestStatus = N'MATCHED'
                  AND x.MatchedTransferNumber = t.TransferNumber
                  AND x.TransferRequestID <> @TransferRequestID)
        ORDER BY b.SnapshotDate DESC, t.TransferNumber ASC, t.TransferID ASC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
