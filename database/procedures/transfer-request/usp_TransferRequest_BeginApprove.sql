-- ============================================================================
-- usp_TransferRequest_BeginApprove — bước 1 của thao tác Đồng ý, chạy TRƯỚC khi gọi ERP (F09, US-SUP-14; BR-67, AC-SUP-14.2, AC-SUP-14.5).
-- Khóa dòng đề nghị (UPDLOCK, HOLDLOCK), kiểm theo thứ tự: không có → 50404; khác SENT → 50409; thiếu ngày xuất dự kiến → 50400.
-- Lưu PlannedShipDate, ghi hai dòng nhật ký 'transfer-request.approve' và 'transfer-request.erp-send', rồi COMMIT để KHÔNG giữ khóa trong lúc chờ ERP.
-- Đề nghị vẫn SENT cho tới khi usp_TransferRequest_ConfirmErpTransfer xác nhận. Bấm lại sau lỗi ERP gọi lại SP này: mỗi lần gửi là một mục nhật ký (AC-SUP-14.26).
-- Kiểm "không trước hôm nay" ở domain của server (BR-67, G9). Trả MỘT dòng dữ liệu thô để Service dựng lệnh gửi ERP.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_BeginApprove
    @TransferRequestID INT,
    @PlannedShipDate   DATE,
    @ActorUserID       INT,
    @ActorUsername     NVARCHAR(50),
    @IpAddress         NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Status NVARCHAR(10), @RequestCode NVARCHAR(30), @OldPlanned DATE;
        SELECT @Status = r.RequestStatus, @RequestCode = r.RequestCode, @OldPlanned = r.PlannedShipDate
        FROM dbo.fact_Transfer_Request r WITH (UPDLOCK, HOLDLOCK)
        WHERE r.TransferRequestID = @TransferRequestID;

        IF @Status IS NULL
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;
        IF @Status <> N'SENT'
            THROW 50409, N'Chỉ đề nghị đang gửi mới được Đồng ý', 1;
        IF @PlannedShipDate IS NULL
            THROW 50400, N'Bắt buộc chọn ngày xuất dự kiến', 1;

        UPDATE dbo.fact_Transfer_Request
        SET PlannedShipDate = @PlannedShipDate
        WHERE TransferRequestID = @TransferRequestID;

        DECLARE @Key NVARCHAR(100) = CAST(@TransferRequestID AS NVARCHAR(100));
        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @OldPlanned AS plannedShipDate FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @PlannedShipDate AS plannedShipDate FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @ApproveDetail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.approve',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @ApproveDetail, @IpAddress = @IpAddress;

        DECLARE @SendDetail NVARCHAR(1000) = (
            SELECT @RequestCode AS requestCode, @PlannedShipDate AS plannedShipDate FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.erp-send',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @SendDetail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;

        SELECT r.TransferRequestID, r.RequestCode, r.RequestStatus,
               r.FromFactoryID, ff.FactoryCode AS FromFactoryCode,
               r.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,
               r.MaterialID, m.MaterialCode,
               r.RequestedQtyKg, r.NeedByDate, r.PlannedShipDate
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.dim_Factory  ff ON ff.FactoryID = r.FromFactoryID
        JOIN dbo.dim_Factory  ft ON ft.FactoryID = r.ToFactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = r.MaterialID
        WHERE r.TransferRequestID = @TransferRequestID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
