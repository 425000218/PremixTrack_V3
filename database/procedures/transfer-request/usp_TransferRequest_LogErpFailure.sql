-- ============================================================================
-- usp_TransferRequest_LogErpFailure — ghi một lần gửi ERP thất bại, KHÔNG đổi trạng thái đề nghị (F09, US-SUP-14; BR-68, AC-SUP-14.8 → .10, Q-108).
-- @ErrorCode: mã lỗi của V3 (ERP_TIMEOUT, ERP_REJECTED…); @ErpErrorCode: mã nghiệp vụ ERP trả về nếu có; @TransferNumber: số TO khi ERP đã tạo TO mà V3 không
-- nhận được (Hủy chạy đúng lúc một lần gửi khác đang chờ ERP) để xử lý tay.
-- Nhật ký 'transfer-request.erp-result' FAILURE. Chỉ ghi các mã trên: không ghi URL, khóa, thân phản hồi của ERP (BR-53, M14 mục 7).
-- Không có đề nghị → 50404; thiếu mã lỗi → 50400. Trả MỘT dòng: TransferRequestID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_LogErpFailure
    @TransferRequestID INT,
    @ErrorCode         NVARCHAR(50),
    @ErpErrorCode      NVARCHAR(50) = NULL,
    @TransferNumber    NVARCHAR(30) = NULL,
    @ActorUserID       INT,
    @ActorUsername     NVARCHAR(50),
    @IpAddress         NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM dbo.fact_Transfer_Request r WHERE r.TransferRequestID = @TransferRequestID)
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;

        DECLARE @Code NVARCHAR(50) = NULLIF(LTRIM(RTRIM(@ErrorCode)), N'');
        IF @Code IS NULL
            THROW 50400, N'Thiếu mã lỗi ERP', 1;

        DECLARE @Detail NVARCHAR(1000) = (
            SELECT @Code AS errorCode, @ErpErrorCode AS erpErrorCode, @TransferNumber AS transferNumber
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Key NVARCHAR(100) = CAST(@TransferRequestID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.erp-result',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'FAILURE', @Detail = @Detail, @IpAddress = @IpAddress;

        SELECT @TransferRequestID AS TransferRequestID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
