-- ============================================================================
-- usp_DemandOverride_History — lịch sử nhu cầu sửa tay của MỘT cặp (nhà máy, NL), chỉ đọc (F04b, US-LOC-03 AC-LOC-03.4; BR-05a, BR-05b).
-- Dùng cho khung "Nhu cầu tháng" của chi tiết cặp và cho Service thêm dòng (cần dòng mới nhất của cặp và ngày chốt mới nhất để
-- domain/overrideRules.ts kiểm tháng được sửa, ngày áp dụng). Không phân trang: tập nhỏ (một cặp, vài dòng mỗi tháng).
-- @PeriodMonth khác NULL → chỉ tháng đó. @OnlyUserID khác NULL mà tài khoản không được gán nhà máy → không trả dòng nào (G5).
-- Trả HAI tập kết quả, THEO THỨ TỰ NÀY:
--   1 Context : một dòng LatestSnapshotDate = ngày chốt mới nhất có On Hand (NULL: chưa nạp; cùng usp_Position_ListSnapshotDates)
--   2 Rows    : các dòng của cặp, tháng mới nhất trước, rồi ngày áp dụng, rồi OverrideID lớn nhất trước
-- Cặp chưa từng có → THROW 50404. SP KHÔNG chọn "dòng đang áp dụng" (domain/demandOverride.ts, G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DemandOverride_History
    @FactoryID   INT,
    @MaterialID  INT,
    @PeriodMonth DATE = NULL,
    @OnlyUserID  INT  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material WHERE FactoryID = @FactoryID AND MaterialID = @MaterialID)
            THROW 50404, N'Cặp nhà máy – nguyên liệu không có', 1;

        SELECT MAX(SnapshotDate) AS LatestSnapshotDate FROM dbo.fact_Inventory_SOH;

        SELECT o.OverrideID, o.FactoryID, o.MaterialID, o.PeriodMonth, o.EffectiveDate, o.DemandQtyKg, o.Reason,
               u.Username AS CreatedByName, o.CreatedAt
        FROM dbo.fact_Demand_Override o
        JOIN dbo.sys_User u ON u.UserID = o.CreatedBy
        WHERE o.FactoryID = @FactoryID AND o.MaterialID = @MaterialID
          AND (@PeriodMonth IS NULL OR o.PeriodMonth = @PeriodMonth)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = o.FactoryID))
        ORDER BY o.PeriodMonth DESC, o.EffectiveDate DESC, o.OverrideID DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
