-- ============================================================================
-- usp_PurchaseNeed_List — danh sách cần mua, chỉ đọc (F08b, US-SUP-10; đặc tả 5.9; GV-08).
-- Lọc: @NeedID (một dòng, dùng sau khi thêm/đổi trạng thái), @Status, @FactoryID. Tìm: mã NL, tên NL, mã nhà máy.
-- Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó (cùng mẫu usp_PurchaseRequest_List); Service vẫn kiểm lại.
-- Sắp xếp động bằng CASE (không SQL động). SP không tính lượng thiếu hay trạng thái (G3).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả (Tất cả / 50 / 20 / 10).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseNeed_List
    @NeedID      INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @Status      NVARCHAR(10)  = NULL,
    @FactoryID   INT           = NULL,
    @OnlyUserID  INT           = NULL,
    @SortColumn  NVARCHAR(20)  = N'createdAt',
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

        SELECT n.NeedID
        INTO #Matched
        FROM dbo.fact_Purchase_Need n
        JOIN dbo.dim_Factory  f ON f.FactoryID  = n.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = n.MaterialID
        WHERE (@NeedID IS NULL OR n.NeedID = @NeedID)
          AND (@Status IS NULL OR n.NeedStatus = @Status)
          AND (@FactoryID IS NULL OR n.FactoryID = @FactoryID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = n.FactoryID))
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\'
               OR f.FactoryCode  LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT n.NeedID, n.FactoryID, f.FactoryCode, f.FactoryName, n.MaterialID, m.MaterialCode, m.MaterialName,
               n.SnapshotDate, n.ShortageKg, n.NeedStatus, cu.Username AS CreatedByName, n.CreatedAt
        FROM #Matched x
        JOIN dbo.fact_Purchase_Need n ON n.NeedID = x.NeedID
        JOIN dbo.dim_Factory  f  ON f.FactoryID  = n.FactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = n.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID    = n.CreatedBy
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode' THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode' THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName' THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName' THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'snapshotDate' THEN n.SnapshotDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'snapshotDate' THEN n.SnapshotDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'shortageKg'   THEN n.ShortageKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'shortageKg'   THEN n.ShortageKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'status'       THEN n.NeedStatus END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'status'       THEN n.NeedStatus END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt'    THEN n.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt'    THEN n.CreatedAt END DESC,
            n.NeedID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
