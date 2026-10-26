-- ============================================================================
-- usp_PurchaseRequest_ChangeStatus — đổi trạng thái một đề nghị mua + nhật ký trong MỘT transaction (F08, US-SUP-07; BR-27, BR-27a, BR-53).
-- Chỉ đề nghị SENT đổi được, đổi tay sang MATCHED (bắt buộc số PO), EXPIRED hoặc CANCELLED; MATCHED, EXPIRED, CANCELLED là trạng thái cuối.
-- Service đã kiểm bằng domain (parseStatusBody, canChangeStatus) và phạm vi nhà máy (G5); SP giữ lớp an toàn dưới khóa
-- (UPDLOCK, HOLDLOCK) nên hai người đổi cùng lúc thì người sau nhận 50409: không có đề nghị → 50404; đã ở trạng thái cuối → 50409
-- (báo trước lỗi dữ liệu); trạng thái đích sai, MATCHED thiếu số PO, số PO dùng cho trạng thái khác → 50400.
-- Số PO chỉ ghi khi MATCHED (CK_Req_Matched). Cảnh báo BR-27c (số PO không có trong PO Pending) chưa làm (xem docs/tien-do.md).
-- Nhật ký 'purchase-request.status', Detail theo BR-53: {"old":{…},"new":{…}}. Trả MỘT dòng: RequestID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseRequest_ChangeStatus
    @RequestID     INT,
    @NewStatus     NVARCHAR(10),
    @PONumber      NVARCHAR(30) = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldStatus NVARCHAR(10), @OldPo NVARCHAR(30);
        SELECT @OldStatus = r.RequestStatus, @OldPo = r.MatchedPONumber
        FROM dbo.fact_Purchase_Request r WITH (UPDLOCK, HOLDLOCK)
        WHERE r.RequestID = @RequestID;

        IF @OldStatus IS NULL
            THROW 50404, N'Không có đề nghị mua này', 1;
        IF @OldStatus <> N'SENT'
            THROW 50409, N'Đề nghị đã ở trạng thái cuối, không đổi được nữa', 1;
        IF @NewStatus IS NULL OR @NewStatus NOT IN (N'MATCHED', N'EXPIRED', N'CANCELLED')
            THROW 50400, N'Trạng thái đích chỉ là MATCHED, EXPIRED hoặc CANCELLED', 1;

        DECLARE @Po NVARCHAR(30) = NULLIF(LTRIM(RTRIM(@PONumber)), N'');
        IF @NewStatus = N'MATCHED' AND @Po IS NULL
            THROW 50400, N'Bắt buộc số PO khi chuyển sang MATCHED', 1;
        IF @NewStatus <> N'MATCHED' AND @Po IS NOT NULL
            THROW 50400, N'Số PO chỉ dùng khi chuyển sang MATCHED', 1;

        UPDATE dbo.fact_Purchase_Request
        SET RequestStatus = @NewStatus, MatchedPONumber = @Po
        WHERE RequestID = @RequestID;

        DECLARE @OldJson NVARCHAR(MAX) = (
            SELECT @OldStatus AS requestStatus, @OldPo AS matchedPONumber FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT @NewStatus AS requestStatus, @Po AS matchedPONumber FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@RequestID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'purchase-request.status',
            @EntityType = N'fact_Purchase_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @RequestID AS RequestID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
