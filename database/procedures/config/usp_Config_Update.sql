-- ============================================================================
-- usp_Config_Update — ghi cấu hình chung cfg_System (ConfigID = 1) (F02b, US-ADM-05; BR-12, BR-12b, BR-53, AC-ADM-05.1 → .5).
-- Nhận đủ 17 tham số (thay cả dòng) + người sửa; ghi UpdatedBy, UpdatedAt và nhật ký 'config.update' trong MỘT transaction.
-- Thứ tự ngưỡng (Critical < Warning < Overstock ≤ OverstockLowUsage, BR-12) và việc không làm sai ngưỡng ghi đè của cặp (BR-12b)
-- do lớp Service kiểm bằng domain TRƯỚC khi gọi, trong cùng transaction với usp_Config_Get @ForUpdate = 1 (G3). SP không lặp lại
-- các quy tắc đó; CHECK của bảng (CK_cfg_Order, CK_cfg_Window…) là lớp an toàn cuối cùng.
-- Nhật ký theo BR-53: {"old":{…},"new":{…}} chỉ gồm tham số ĐỔI (so JSON hàng cũ và mới bằng OPENJSON), nên vừa trong 1000 ký tự;
-- nếu vẫn dài hơn thì chỉ giữ tên các tham số đổi. Không có dòng cấu hình → 50404.
-- F09 (BR-64): thêm @TransferLeadDays (0 → 30). Tham số TÙY CHỌN: NULL = giữ nguyên giá trị hiện tại, nên code cũ chưa truyền vẫn chạy;
-- ngoài 0 → 30 → 50400 (CHECK CK_cfg_TransferLead là lớp an toàn cuối). Giá trị đổi được ghi vào nhật ký như các tham số khác (AC-SUP-13.11).
-- Trả MỘT dòng: ConfigID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Config_Update
    @StandardMonthDays     SMALLINT,
    @CriticalDays          DECIMAL(6,1),
    @WarningDays           DECIMAL(6,1),
    @OverstockDays         DECIMAL(6,1),
    @OverstockDaysLowUsage DECIMAL(6,1),
    @LowUsageKgPerMonth    DECIMAL(18,0),
    @MinActiveDays         TINYINT,
    @ActualWindowDays      TINYINT,
    @PoLateMonths          TINYINT,
    @PoAgeReference        NVARCHAR(10),
    @DeliveryDays          DECIMAL(6,1),
    @BulkDeliveryKg        DECIMAL(18,0),
    @UnusedStockDays       SMALLINT,
    @ReorderCoverDays      DECIMAL(6,1),
    @UsageDeviationPct     DECIMAL(5,1),
    @StaleDataDays         SMALLINT,
    @TransitAlertDays      SMALLINT,
    @TransferLeadDays      TINYINT = NULL,
    @ActorUserID           INT,
    @ActorUsername         NVARCHAR(50),
    @IpAddress             NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.cfg_System WITH (UPDLOCK, HOLDLOCK) WHERE ConfigID = 1)
            THROW 50404, N'Chưa có dòng cấu hình chung', 1;
        IF @TransferLeadDays IS NOT NULL AND @TransferLeadDays > 30
            THROW 50400, N'Số ngày vận chuyển điều chuyển phải từ 0 đến 30', 1;

        DECLARE @OldRow NVARCHAR(MAX) = (
            SELECT StandardMonthDays AS standardMonthDays, CriticalDays AS criticalDays, WarningDays AS warningDays,
                   OverstockDays AS overstockDays, OverstockDaysLowUsage AS overstockDaysLowUsage, LowUsageKgPerMonth AS lowUsageKgPerMonth,
                   MinActiveDays AS minActiveDays, ActualWindowDays AS actualWindowDays, PoLateMonths AS poLateMonths,
                   PoAgeReference AS poAgeReference, DeliveryDays AS deliveryDays, BulkDeliveryKg AS bulkDeliveryKg,
                   UnusedStockDays AS unusedStockDays, ReorderCoverDays AS reorderCoverDays, UsageDeviationPct AS usageDeviationPct,
                   StaleDataDays AS staleDataDays, TransitAlertDays AS transitAlertDays, TransferLeadDays AS transferLeadDays
            FROM dbo.cfg_System WHERE ConfigID = 1
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        UPDATE dbo.cfg_System
        SET StandardMonthDays = @StandardMonthDays, CriticalDays = @CriticalDays, WarningDays = @WarningDays,
            OverstockDays = @OverstockDays, OverstockDaysLowUsage = @OverstockDaysLowUsage, LowUsageKgPerMonth = @LowUsageKgPerMonth,
            MinActiveDays = @MinActiveDays, ActualWindowDays = @ActualWindowDays, PoLateMonths = @PoLateMonths,
            PoAgeReference = @PoAgeReference, DeliveryDays = @DeliveryDays, BulkDeliveryKg = @BulkDeliveryKg,
            UnusedStockDays = @UnusedStockDays, ReorderCoverDays = @ReorderCoverDays, UsageDeviationPct = @UsageDeviationPct,
            StaleDataDays = @StaleDataDays, TransitAlertDays = @TransitAlertDays,
            TransferLeadDays = ISNULL(@TransferLeadDays, TransferLeadDays),
            UpdatedBy = @ActorUserID, UpdatedAt = SYSUTCDATETIME()
        WHERE ConfigID = 1;

        DECLARE @NewRow NVARCHAR(MAX) = (
            SELECT StandardMonthDays AS standardMonthDays, CriticalDays AS criticalDays, WarningDays AS warningDays,
                   OverstockDays AS overstockDays, OverstockDaysLowUsage AS overstockDaysLowUsage, LowUsageKgPerMonth AS lowUsageKgPerMonth,
                   MinActiveDays AS minActiveDays, ActualWindowDays AS actualWindowDays, PoLateMonths AS poLateMonths,
                   PoAgeReference AS poAgeReference, DeliveryDays AS deliveryDays, BulkDeliveryKg AS bulkDeliveryKg,
                   UnusedStockDays AS unusedStockDays, ReorderCoverDays AS reorderCoverDays, UsageDeviationPct AS usageDeviationPct,
                   StaleDataDays AS staleDataDays, TransitAlertDays AS transitAlertDays, TransferLeadDays AS transferLeadDays
            FROM dbo.cfg_System WHERE ConfigID = 1
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);

        -- Chỉ các tham số có giá trị khác nhau (type 1 = chuỗi → thêm dấu nháy; số giữ nguyên).
        DECLARE @Changed TABLE (K NVARCHAR(50), OldV NVARCHAR(100), NewV NVARCHAR(100), T INT);
        INSERT INTO @Changed (K, OldV, NewV, T)
        SELECT o.[key], o.value, n.value, n.type
        FROM OPENJSON(@OldRow) o
        JOIN OPENJSON(@NewRow) n ON n.[key] = o.[key]
        WHERE o.value <> n.value;

        DECLARE @OldJson NVARCHAR(MAX) = N'{' + ISNULL((SELECT STRING_AGG(
            N'"' + K + N'":' + CASE WHEN T = 1 THEN N'"' + STRING_ESCAPE(OldV, 'json') + N'"' ELSE OldV END, N',') FROM @Changed), N'') + N'}';
        DECLARE @NewJson NVARCHAR(MAX) = N'{' + ISNULL((SELECT STRING_AGG(
            N'"' + K + N'":' + CASE WHEN T = 1 THEN N'"' + STRING_ESCAPE(NewV, 'json') + N'"' ELSE NewV END, N',') FROM @Changed), N'') + N'}';
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}';
        IF LEN(@Detail) > 1000
            SET @Detail = N'{"old":{},"new":{"changedFields":' + (SELECT N'[' + STRING_AGG(N'"' + K + N'"', N',') + N']' FROM @Changed) + N'}}';
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'config.update',
            @EntityType = N'cfg_System', @EntityKey = N'1', @Result = N'SUCCESS', @Detail = @Detail2, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT 1 AS ConfigID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
