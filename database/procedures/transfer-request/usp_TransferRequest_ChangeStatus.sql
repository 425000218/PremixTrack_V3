-- ============================================================================
-- usp_TransferRequest_ChangeStatus — đổi trạng thái một đề nghị điều chuyển + nhật ký trong MỘT transaction (F09, US-SUP-13; BR-63, BR-65, BR-53).
-- Chỉ đề nghị SENT đổi được, đổi tay sang MATCHED (bắt buộc số TO), EXPIRED hoặc CANCELLED; MATCHED, EXPIRED, CANCELLED là trạng thái cuối
-- (không tự hết hạn). Service đã kiểm bằng domain (chuyển trạng thái, BR-63) và phạm vi nhà máy (G5, BR-66); SP giữ lớp an toàn dưới khóa
-- (UPDLOCK, HOLDLOCK) nên hai người đổi cùng lúc thì người sau nhận 50409. Thứ tự kiểm (cùng usp_PurchaseRequest_ChangeStatus):
--   không có đề nghị → 50404; đã ở trạng thái cuối → 50409 (báo trước lỗi dữ liệu); trạng thái đích sai, MATCHED thiếu số TO, số TO dùng cho
--   trạng thái khác → 50400; số TO đã gắn với đề nghị MATCHED KHÁC → 50409 (BR-65, AC-SUP-13.8; UX_TrReq_MatchedTO là lớp an toàn cuối).
-- Số TO chỉ ghi khi MATCHED (CK_TrReq_Matched). SP không bắt buộc số TO đã có trong fact_Internal_Transfer: ứng viên lấy từ
-- usp_TransferRequest_ListMatchCandidates, người dùng chịu trách nhiệm xác nhận (Q-080).
-- Nhật ký 'transfer-request.status', Detail theo BR-53: {"old":{…},"new":{…}}. Trả MỘT dòng: TransferRequestID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_ChangeStatus
    @TransferRequestID INT,
    @NewStatus         NVARCHAR(10),
    @TransferNumber    NVARCHAR(30) = NULL,
    @ActorUserID       INT,
    @ActorUsername     NVARCHAR(50),
    @IpAddress         NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldStatus NVARCHAR(10), @OldTo NVARCHAR(30);
        SELECT @OldStatus = r.RequestStatus, @OldTo = r.MatchedTransferNumber
        FROM dbo.fact_Transfer_Request r WITH (UPDLOCK, HOLDLOCK)
        WHERE r.TransferRequestID = @TransferRequestID;

        IF @OldStatus IS NULL
            THROW 50404, N'Không có đề nghị điều chuyển này', 1;
        IF @OldStatus <> N'SENT'
            THROW 50409, N'Đề nghị đã ở trạng thái cuối, không đổi được nữa', 1;
        IF @NewStatus IS NULL OR @NewStatus NOT IN (N'MATCHED', N'EXPIRED', N'CANCELLED')
            THROW 50400, N'Trạng thái đích chỉ là MATCHED, EXPIRED hoặc CANCELLED', 1;

        DECLARE @To NVARCHAR(30) = NULLIF(LTRIM(RTRIM(@TransferNumber)), N'');
        IF @NewStatus = N'MATCHED' AND @To IS NULL
            THROW 50400, N'Bắt buộc số TO khi chuyển sang MATCHED', 1;
        IF @NewStatus <> N'MATCHED' AND @To IS NOT NULL
            THROW 50400, N'Số TO chỉ dùng khi chuyển sang MATCHED', 1;

        IF @NewStatus = N'MATCHED'
           AND EXISTS (SELECT 1 FROM dbo.fact_Transfer_Request x WITH (UPDLOCK, HOLDLOCK)
                       WHERE x.RequestStatus = N'MATCHED' AND x.MatchedTransferNumber = @To
                         AND x.TransferRequestID <> @TransferRequestID)
            THROW 50409, N'Số TO này đã gắn với một đề nghị điều chuyển khác', 1;

        UPDATE dbo.fact_Transfer_Request
        SET RequestStatus = @NewStatus, MatchedTransferNumber = @To
        WHERE TransferRequestID = @TransferRequestID;

        DECLARE @OldJson NVARCHAR(MAX) = (
            SELECT @OldStatus AS requestStatus, @OldTo AS matchedTransferNumber FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT @NewStatus AS requestStatus, @To AS matchedTransferNumber FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@TransferRequestID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.status',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @TransferRequestID AS TransferRequestID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
