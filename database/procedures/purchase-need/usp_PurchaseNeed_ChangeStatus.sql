-- ============================================================================
-- usp_PurchaseNeed_ChangeStatus — đổi trạng thái một dòng danh sách cần mua + nhật ký trong MỘT transaction
-- (F08b, US-SUP-10; AC-SUP-10.3; đặc tả 5.9). Chỉ dòng WAITING đổi được, sang CONVERTED (đã chuyển) hoặc DROPPED (BỎ);
-- CONVERTED, DROPPED là trạng thái cuối. "Đã chuyển" chỉ là nhãn người dùng đặt: hệ thống KHÔNG tự tạo đề nghị mua (5.9).
-- Service đã kiểm bằng domain (canChangeNeedStatus) và phạm vi nhà máy (G5); SP giữ lớp an toàn dưới khóa (UPDLOCK, HOLDLOCK):
-- không có dòng → 50404; đã ở trạng thái cuối → 50409 (báo trước lỗi dữ liệu); trạng thái đích sai → 50400.
-- Nhật ký 'purchase-need.status', Detail theo BR-53: {"old":{"needStatus":…},"new":{"needStatus":…}}. Trả MỘT dòng: NeedID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseNeed_ChangeStatus
    @NeedID        INT,
    @NewStatus     NVARCHAR(10),
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldStatus NVARCHAR(10);
        SELECT @OldStatus = n.NeedStatus
        FROM dbo.fact_Purchase_Need n WITH (UPDLOCK, HOLDLOCK)
        WHERE n.NeedID = @NeedID;

        IF @OldStatus IS NULL
            THROW 50404, N'Không có dòng cần mua này', 1;
        IF @OldStatus <> N'WAITING'
            THROW 50409, N'Dòng cần mua đã ở trạng thái cuối, không đổi được nữa', 1;
        IF @NewStatus IS NULL OR @NewStatus NOT IN (N'CONVERTED', N'DROPPED')
            THROW 50400, N'Trạng thái đích chỉ là CONVERTED hoặc DROPPED', 1;

        UPDATE dbo.fact_Purchase_Need SET NeedStatus = @NewStatus WHERE NeedID = @NeedID;

        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @OldStatus AS needStatus FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @NewStatus AS needStatus FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@NeedID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'purchase-need.status',
            @EntityType = N'fact_Purchase_Need', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @NeedID AS NeedID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
