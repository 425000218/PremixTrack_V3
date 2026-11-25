-- ============================================================================
-- usp_Block_Summary — số tóm tắt cho 3 thẻ của màn Tồn bị khóa, chỉ đọc (F06, US-LOC-02, US-VIE-03; BR-28).
-- Cùng bộ lọc với usp_Block_List (nhà máy, nguyên liệu, tìm mã NL, tên NL, lý do; phạm vi nhà máy @OnlyUserID, G5)
-- NHƯNG KHÔNG nhận @Status: ba thẻ luôn cho thấy cả hai trạng thái, bấm chip trạng thái không làm số thẻ đổi.
-- Trạng thái suy ra từ EndDate như usp_Block_List: ACTIVE = EndDate IS NULL; RELEASED = EndDate IS NOT NULL.
-- Trả MỘT dòng: ActiveCount (số lệnh đang khóa), ActiveKg (tổng kg của các lệnh đang khóa), ReleasedCount (số lệnh đã mở).
-- Chỉ đếm và cộng dữ liệu thô; không công thức nghiệp vụ nào khác (G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Block_Summary
    @Search      NVARCHAR(100) = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @OnlyUserID  INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT
            ISNULL(SUM(CASE WHEN b.EndDate IS NULL THEN 1 ELSE 0 END), 0)                   AS ActiveCount,
            ISNULL(SUM(CASE WHEN b.EndDate IS NULL THEN b.BlockedQtyKg ELSE 0 END), 0)      AS ActiveKg,
            ISNULL(SUM(CASE WHEN b.EndDate IS NOT NULL THEN 1 ELSE 0 END), 0)               AS ReleasedCount
        FROM dbo.fact_Inventory_Block b
        JOIN dbo.dim_Material m ON m.MaterialID = b.MaterialID
        WHERE (@FactoryID IS NULL OR b.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR b.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = b.FactoryID))
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\'
               OR b.Reason       LIKE @Pattern ESCAPE N'\');
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
