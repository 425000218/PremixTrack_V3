-- ============================================================================
-- usp_TransferRequest_ConfirmErpTransfer — bước cuối của Đồng ý: lưu kết quả ERP trong MỘT transaction (F09, US-SUP-14; BR-67, BR-68, BR-70;
-- AC-SUP-14.2, .11, .12, .13, .22, .23, .29). Cũng dùng khi Hủy tra thấy ERP đã có TO (Q-108).
-- Thứ tự kiểm dưới khóa (UPDLOCK, HOLDLOCK): không có đề nghị → 50404; khác SENT (đã MATCHED, CANCELLED, EXPIRED) → 50409; thiếu số TO, ngày giao dịch,
-- ngày xuất dự kiến → 50400; số TO đã gắn đề nghị MATCHED khác → 50409; số TO đã có trong V3 nhưng khác nguyên liệu hoặc khác tuyến → 50409
-- (MOCK_SV bị đặt lại bộ đếm, plan mục 10: không ghi đè TO cũ).
-- Dòng TO theo khóa (số TO, nguyên liệu): chưa có thì tạo lần ghi ERP_API rồi thêm dòng Created; có rồi (file đã nạp trước) thì GIỮ NGUYÊN, không tạo lần ghi,
-- không làm lùi trạng thái (AC-SUP-14.23). Lần ghi ERP_API: SnapshotDate = ngày giao dịch ERP trả về để file đầu tiên chứa TO ghi đè được (BR-19a, BR-70);
-- CutoffDate NULL; FileName = ERP_API:<mã đề nghị>; 1 dòng hợp lệ.
-- @PlannedShipDate = ngày ERP trả về (Q-109: gửi lại với ngày khác thì ERP giữ ngày đầu); NULL = giữ ngày đã lưu ở usp_TransferRequest_BeginApprove.
-- Số kg lấy từ đề nghị; Service đã đối chiếu phản hồi ERP với đề nghị trước khi gọi SP (AC-SUP-14.10). SP không tính gì (G3).
-- Nhật ký 'transfer-request.erp-result' SUCCESS, Detail theo BR-53: {"old":{…},"new":{…},"idempotentReplay":…}.
-- Trả MỘT dòng: TransferRequestID, TransferNumber, PlannedShipDate, BatchID (NULL khi dòng TO đã có), TransferRowInserted.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_ConfirmErpTransfer
    @TransferRequestID INT,
    @TransferNumber    NVARCHAR(30),
    @TransactionDate   DATE,
    @PlannedShipDate   DATE = NULL,
    @IdempotentReplay  BIT  = 0,
    @ActorUserID       INT,
    @ActorUsername     NVARCHAR(50),
    @IpAddress         NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Status NVARCHAR(10), @RequestCode NVARCHAR(30), @OldTo NVARCHAR(30), @OldPlanned DATE,
                @FromFactoryID INT, @ToFactoryID INT, @MaterialID INT, @QtyKg DECIMAL(18,0);
        SELECT @Status = r.RequestStatus, @RequestCode = r.RequestCode, @OldTo = r.MatchedTransferNumber, @OldPlanned = r.PlannedShipDate,
               @FromFactoryID = r.FromFactoryID, @ToFactoryID = r.ToFactoryID, @MaterialID = r.MaterialID, @QtyKg = r.RequestedQtyKg
        FROM dbo.fact_Transfer_Request r WITH (UPDLOCK, HOLDLOCK)
        WHERE r.TransferRequestID = @TransferRequestID;

        IF @Status IS NULL
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;
        IF @Status <> N'SENT'
            THROW 50409, N'Đề nghị không còn ở trạng thái đang gửi', 1;

        DECLARE @To NVARCHAR(30) = NULLIF(LTRIM(RTRIM(@TransferNumber)), N'');
        DECLARE @Planned DATE = ISNULL(@PlannedShipDate, @OldPlanned);
        IF @To IS NULL
            THROW 50400, N'Thiếu số TO do ERP trả về', 1;
        IF @TransactionDate IS NULL
            THROW 50400, N'Thiếu ngày giao dịch do ERP trả về', 1;
        IF @Planned IS NULL
            THROW 50400, N'Thiếu ngày xuất dự kiến', 1;

        IF EXISTS (SELECT 1 FROM dbo.fact_Transfer_Request x WITH (UPDLOCK, HOLDLOCK)
                   WHERE x.RequestStatus = N'MATCHED' AND x.MatchedTransferNumber = @To
                     AND x.TransferRequestID <> @TransferRequestID)
            THROW 50409, N'Số TO này đã gắn với một đề nghị điều chuyển khác', 1;

        IF EXISTS (SELECT 1 FROM dbo.fact_Internal_Transfer t WITH (UPDLOCK, HOLDLOCK)
                   WHERE t.TransferNumber = @To
                     AND (t.MaterialID <> @MaterialID OR t.FromFactoryID <> @FromFactoryID OR t.ToFactoryID <> @ToFactoryID))
            THROW 50409, N'Số TO này đã có trong hệ thống với nguyên liệu hoặc tuyến khác', 1;

        DECLARE @BatchID INT = NULL, @RowInserted BIT = 0;
        IF NOT EXISTS (SELECT 1 FROM dbo.fact_Internal_Transfer t WITH (UPDLOCK, HOLDLOCK)
                       WHERE t.TransferNumber = @To AND t.MaterialID = @MaterialID)
        BEGIN
            INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, CutoffDate, FileName, TotalRows, ValidRows, ErrorRows, ImportedBy)
            VALUES (N'ERP_API', @TransactionDate, NULL, N'ERP_API:' + @RequestCode, 1, 1, 0, @ActorUserID);
            SET @BatchID = CAST(SCOPE_IDENTITY() AS INT);

            INSERT INTO dbo.fact_Internal_Transfer
                (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate, TransferQtyKg, BatchID)
            VALUES
                (@To, @MaterialID, @FromFactoryID, @ToFactoryID, N'Created', NULL, NULL, @QtyKg, @BatchID);
            SET @RowInserted = 1;
        END;

        UPDATE dbo.fact_Transfer_Request
        SET RequestStatus = N'MATCHED', MatchedTransferNumber = @To, PlannedShipDate = @Planned
        WHERE TransferRequestID = @TransferRequestID;

        DECLARE @OldJson NVARCHAR(MAX) = (
            SELECT @Status AS requestStatus, @OldTo AS matchedTransferNumber, @OldPlanned AS plannedShipDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT N'MATCHED' AS requestStatus, @To AS matchedTransferNumber, @Planned AS plannedShipDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Replay NVARCHAR(5) = CASE WHEN @IdempotentReplay = 1 THEN N'true' ELSE N'false' END;
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N',"idempotentReplay":' + @Replay + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@TransferRequestID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.erp-result',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;

        SELECT @TransferRequestID AS TransferRequestID, @To AS TransferNumber, @Planned AS PlannedShipDate,
               @BatchID AS BatchID, @RowInserted AS TransferRowInserted;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
