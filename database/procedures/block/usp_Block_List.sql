-- ============================================================================
-- usp_Block_List — danh sách lệnh khóa hàng, chỉ đọc (F06, US-LOC-02, US-VIE-03; BR-28, đặc tả 5.6, 6.5).
-- Lọc: @BlockID (một lệnh, dùng khi mở khóa), @FactoryID, @MaterialID, @Status. Trạng thái suy ra từ EndDate (BR-28):
-- ACTIVE = chưa có EndDate (đang khóa); RELEASED = đã có EndDate (đã mở). Không có cột trạng thái.
-- Tìm: mã NL, tên NL, lý do. Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó
-- (cùng mẫu usp_Position_LoadSnapshot); lớp Service vẫn kiểm lại quyền theo nhà máy.
-- Sắp xếp động bằng CASE (không SQL động). SP KHÔNG tính tồn khả dụng hay trạng thái hiển thị (G3).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Block_List
    @BlockID     INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @Status      NVARCHAR(10)  = NULL,
    @OnlyUserID  INT           = NULL,
    @SortColumn  NVARCHAR(20)  = N'startDate',
    @SortDesc    BIT           = 1,
    @Offset      INT           = 0,
    @Limit       INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT b.BlockID
        INTO #Matched
        FROM dbo.fact_Inventory_Block b
        JOIN dbo.dim_Material m ON m.MaterialID = b.MaterialID
        WHERE (@BlockID IS NULL OR b.BlockID = @BlockID)
          AND (@FactoryID IS NULL OR b.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR b.MaterialID = @MaterialID)
          AND (@Status IS NULL
               OR (@Status = N'ACTIVE' AND b.EndDate IS NULL)
               OR (@Status = N'RELEASED' AND b.EndDate IS NOT NULL))
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = b.FactoryID))
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\'
               OR b.Reason       LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT b.BlockID, b.FactoryID, f.FactoryCode, f.FactoryName,
               b.MaterialID, m.MaterialCode, m.MaterialName,
               b.BlockedQtyKg, b.Reason, b.StartDate, b.EndDate,
               cu.Username AS CreatedByName, b.CreatedAt,
               ru.Username AS ReleasedByName, b.ReleasedAt
        FROM #Matched x
        JOIN dbo.fact_Inventory_Block b ON b.BlockID = x.BlockID
        JOIN dbo.dim_Factory  f  ON f.FactoryID  = b.FactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = b.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID    = b.CreatedBy
        LEFT JOIN dbo.sys_User ru ON ru.UserID   = b.ReleasedBy
        ORDER BY
            CASE WHEN @SortColumn = N'endDate' AND b.EndDate IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode' THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode' THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName' THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName' THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'blockedKg'    THEN b.BlockedQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'blockedKg'    THEN b.BlockedQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'startDate'    THEN b.StartDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'startDate'    THEN b.StartDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'endDate'      THEN b.EndDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'endDate'      THEN b.EndDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'status'       THEN CASE WHEN b.EndDate IS NULL THEN 0 ELSE 1 END END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'status'       THEN CASE WHEN b.EndDate IS NULL THEN 0 ELSE 1 END END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt'    THEN b.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt'    THEN b.CreatedAt END DESC,
            b.BlockID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
