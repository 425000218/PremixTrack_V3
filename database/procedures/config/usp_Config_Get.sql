-- ============================================================================
-- usp_Config_Get — đọc dòng cấu hình chung cfg_System (ConfigID = 1), chỉ đọc (F02b, BR-12, AC-ADM-05.1).
-- @ForUpdate = 1: khóa dòng (UPDLOCK, HOLDLOCK) cho đến hết transaction của lớp gọi. Dùng khi "đổi cấu hình chung" hoặc
-- "ghi đè ngưỡng cặp" để hai việc không chạy xen nhau (BR-12b): repository mở transaction, gọi SP này rồi kiểm ở domain, rồi ghi.
-- Gọi ngoài transaction thì khóa nhả ngay. Trả MỘT dòng thô: 17 tham số + người sửa (tên đăng nhập) + thời điểm + TransferLeadDays (BR-64, F09,
-- THÊM Ở CUỐI nên mã đọc theo tên cột hay vị trí cũ vẫn chạy); không có tính toán (G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Config_Get
    @ForUpdate BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF ISNULL(@ForUpdate, 0) = 1
        BEGIN
            SELECT c.StandardMonthDays, c.CriticalDays, c.WarningDays, c.OverstockDays, c.OverstockDaysLowUsage, c.LowUsageKgPerMonth,
                   c.MinActiveDays, c.ActualWindowDays, c.PoLateMonths, c.PoAgeReference, c.DeliveryDays, c.BulkDeliveryKg,
                   c.UnusedStockDays, c.ReorderCoverDays, c.UsageDeviationPct, c.StaleDataDays, c.TransitAlertDays,
                   u.Username AS UpdatedByName, c.UpdatedAt, c.TransferLeadDays
            FROM dbo.cfg_System c WITH (UPDLOCK, HOLDLOCK)
            LEFT JOIN dbo.sys_User u ON u.UserID = c.UpdatedBy
            WHERE c.ConfigID = 1;
        END
        ELSE
        BEGIN
            SELECT c.StandardMonthDays, c.CriticalDays, c.WarningDays, c.OverstockDays, c.OverstockDaysLowUsage, c.LowUsageKgPerMonth,
                   c.MinActiveDays, c.ActualWindowDays, c.PoLateMonths, c.PoAgeReference, c.DeliveryDays, c.BulkDeliveryKg,
                   c.UnusedStockDays, c.ReorderCoverDays, c.UsageDeviationPct, c.StaleDataDays, c.TransitAlertDays,
                   u.Username AS UpdatedByName, c.UpdatedAt, c.TransferLeadDays
            FROM dbo.cfg_System c
            LEFT JOIN dbo.sys_User u ON u.UserID = c.UpdatedBy
            WHERE c.ConfigID = 1;
        END;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
