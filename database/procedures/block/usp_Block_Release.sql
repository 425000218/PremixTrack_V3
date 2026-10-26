-- ============================================================================
-- usp_Block_Release — mở khóa: ghi EndDate, người mở, thời điểm + nhật ký trong MỘT transaction (F06, BR-28, BR-53).
-- Lớp Service đã kiểm phạm vi nhà máy và dùng domain checkRelease; SP giữ lớp an toàn dưới khóa (UPDLOCK, HOLDLOCK):
-- không có lệnh → 50404; lệnh đã mở → 50409 (báo trước lỗi ngày, FEATURE-06); EndDate < StartDate → 50400.
-- Ngày kết thúc bằng ngày bắt đầu được phép (CK_Block_Dates). Hai người mở cùng lúc: người sau nhận 50409.
-- @Note (ghi chú mở khóa, tùy chọn) không có cột riêng: chỉ ghi vào nhật ký, không đổi schema.
-- Nhật ký 'block.release', Detail theo BR-53: {"old":{…},"new":{…}}; quá 1000 ký tự thì bỏ lý do và ghi chú, giữ tóm tắt.
-- Trả MỘT dòng: BlockID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Block_Release
    @BlockID       INT,
    @EndDate       DATE,
    @Note          NVARCHAR(250) = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @FactoryID INT, @MaterialID INT, @Qty DECIMAL(18,0), @Reason NVARCHAR(250), @Start DATE, @OldEnd DATE;
        SELECT @FactoryID = b.FactoryID, @MaterialID = b.MaterialID, @Qty = b.BlockedQtyKg,
               @Reason = b.Reason, @Start = b.StartDate, @OldEnd = b.EndDate
        FROM dbo.fact_Inventory_Block b WITH (UPDLOCK, HOLDLOCK)
        WHERE b.BlockID = @BlockID;

        IF @FactoryID IS NULL
            THROW 50404, N'Không có lệnh khóa này', 1;
        IF @OldEnd IS NOT NULL
            THROW 50409, N'Lệnh khóa này đã được mở khóa', 1;
        IF @EndDate IS NULL OR @EndDate < @Start
            THROW 50400, N'Ngày kết thúc phải từ ngày bắt đầu trở đi', 1;

        DECLARE @Note2 NVARCHAR(250) = NULLIF(LTRIM(RTRIM(@Note)), N'');
        UPDATE dbo.fact_Inventory_Block
        SET EndDate = @EndDate, ReleasedBy = @ActorUserID, ReleasedAt = SYSUTCDATETIME()
        WHERE BlockID = @BlockID;

        DECLARE @OldJson NVARCHAR(MAX) = (
            SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @Qty AS blockedQtyKg, @Reason AS reason,
                   CONVERT(NVARCHAR(10), @Start, 23) AS startDate, CAST(NULL AS NVARCHAR(10)) AS endDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @Qty AS blockedQtyKg, @Reason AS reason,
                   CONVERT(NVARCHAR(10), @Start, 23) AS startDate, CONVERT(NVARCHAR(10), @EndDate, 23) AS endDate,
                   @Note2 AS releaseNote
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}';
        IF LEN(@Detail) > 1000
        BEGIN
            SET @OldJson = (
                SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @Qty AS blockedQtyKg,
                       CONVERT(NVARCHAR(10), @Start, 23) AS startDate, CAST(NULL AS NVARCHAR(10)) AS endDate
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @NewJson = (
                SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @Qty AS blockedQtyKg,
                       CONVERT(NVARCHAR(10), @Start, 23) AS startDate, CONVERT(NVARCHAR(10), @EndDate, 23) AS endDate
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @Detail = N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}';
        END;
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@BlockID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'block.release',
            @EntityType = N'fact_Inventory_Block', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail2, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @BlockID AS BlockID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
