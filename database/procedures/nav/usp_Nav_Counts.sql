-- ============================================================================
-- usp_Nav_Counts — số đếm cạnh mục thanh bên (B7, AC-LAY-09.x), chỉ đọc.
-- Trả MỘT dòng: SentPurchaseRequests (đề nghị mua RequestStatus = SENT, tức đã gửi chưa khớp PO) và SentTransferRequests
-- (đề nghị điều chuyển RequestStatus = SENT). Số "Nguy cấp" của Vị thế KHÔNG đếm ở đây: mức tính ở domain (G3) nên Service đếm
-- từ kết quả domain. Cờ @IncludePurchaseRequests / @IncludeTransferRequests = 0 thì cột tương ứng trả NULL (người gọi thiếu quyền
-- xem mục đó; Service quyết theo quyền, SP không biết quyền).
-- Phạm vi nhà máy (G5): @OnlyUserID khác NULL → đề nghị mua chỉ ở nhà máy gán cho tài khoản đó; đề nghị điều chuyển có nhà máy cho
-- HOẶC nhà máy nhận thuộc nhà máy gán (BR-66; cùng mẫu usp_PurchaseRequest_List, usp_TransferRequest_List). NULL = mọi nhà máy.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Nav_Counts
    @OnlyUserID              INT = NULL,
    @IncludePurchaseRequests BIT = 1,
    @IncludeTransferRequests BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT
            CASE WHEN @IncludePurchaseRequests = 1 THEN (
                SELECT COUNT(*)
                FROM dbo.fact_Purchase_Request r
                WHERE r.RequestStatus = N'SENT'
                  AND (@OnlyUserID IS NULL OR EXISTS (
                        SELECT 1 FROM dbo.sys_User_Factory uf
                        WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = r.FactoryID))
            ) END AS SentPurchaseRequests,
            CASE WHEN @IncludeTransferRequests = 1 THEN (
                SELECT COUNT(*)
                FROM dbo.fact_Transfer_Request t
                WHERE t.RequestStatus = N'SENT'
                  AND (@OnlyUserID IS NULL OR EXISTS (
                        SELECT 1 FROM dbo.sys_User_Factory uf
                        WHERE uf.UserID = @OnlyUserID
                          AND (uf.FactoryID = t.FromFactoryID OR uf.FactoryID = t.ToFactoryID)))
            ) END AS SentTransferRequests;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
