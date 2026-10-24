-- ============================================================================
-- usp_Transfer_List — danh sách TO theo dòng (TransferNumber, MaterialID), chỉ đọc (plan TASK-TO T1, BR-42, BR-46).
-- Lọc: trạng thái, kho đi, kho đến, nguyên liệu, Category, Nhóm (BR-32), khoảng ngày xuất, chỉ đang đi đường.
-- Tìm: số TO, mã và tên nguyên liệu. Phạm vi nhà máy (BR-45): @OnlyUserID khác NULL → TO có kho đi HOẶC kho đến
-- thuộc nhà máy gán cho tài khoản đó (cùng mẫu usp_FactoryMaterial_List). Lớp Service quyết định có truyền @OnlyUserID.
-- Lọc "đang đi đường" = công thức BR-20 tại ngày chốt mới nhất (@SnapshotDate), viết lại dạng điều kiện để phân trang
-- đúng; domain (transferStatus.ts) tính trạng thái hiển thị, test đối chiếu hai bên ở tests/db/transfer.db.test.ts.
-- SP KHÔNG tính trạng thái, tuổi, cờ (G3, DEC-04).
-- Trả HAI tập kết quả: (1) TotalItems, SnapshotDate, TransitAlertDays; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- Ngày chốt mới nhất = ngày lớn nhất của lần nạp bộ 5 file (ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER); nạp Master không tính.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Transfer_List
    @Search         NVARCHAR(100) = NULL,
    @Status         NVARCHAR(10)  = NULL,
    @FromFactoryID  INT           = NULL,
    @ToFactoryID    INT           = NULL,
    @MaterialID     INT           = NULL,
    @Category       NVARCHAR(50)  = NULL,
    @MaterialGroup  NVARCHAR(20)  = NULL,
    @ShippedFrom    DATE          = NULL,
    @ShippedTo      DATE          = NULL,
    @InTransitOnly  BIT           = NULL,
    @OnlyUserID     INT           = NULL,
    @SortColumn     NVARCHAR(20)  = N'transferNumber',
    @SortDesc       BIT           = 0,
    @Offset         INT           = 0,
    @Limit          INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE = (
            SELECT MAX(b.SnapshotDate) FROM dbo.sys_Import_Batch b
            WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'));
        DECLARE @TransitAlertDays SMALLINT = (SELECT c.TransitAlertDays FROM dbo.cfg_System c WHERE c.ConfigID = 1);

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT t.TransferID
        INTO #Matched
        FROM dbo.fact_Internal_Transfer t
        JOIN dbo.dim_Material m ON m.MaterialID = t.MaterialID
        WHERE (@Status IS NULL OR t.TransferStatus = @Status)
          AND (@FromFactoryID IS NULL OR t.FromFactoryID = @FromFactoryID)
          AND (@ToFactoryID IS NULL OR t.ToFactoryID = @ToFactoryID)
          AND (@MaterialID IS NULL OR t.MaterialID = @MaterialID)
          AND (@Category IS NULL OR m.Category = @Category)
          AND (@MaterialGroup IS NULL OR m.MaterialGroup = @MaterialGroup)
          AND (@ShippedFrom IS NULL OR t.ShippedDate >= @ShippedFrom)
          AND (@ShippedTo IS NULL OR t.ShippedDate <= @ShippedTo)
          AND (ISNULL(@InTransitOnly, 0) = 0
               OR (t.TransferStatus <> N'Created'
                   AND t.ShippedDate <= @SnapshotDate
                   AND (t.ReceivedDate IS NULL OR t.ReceivedDate > @SnapshotDate)))
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID
                  AND (uf.FactoryID = t.FromFactoryID OR uf.FactoryID = t.ToFactoryID)))
          AND (@Pattern IS NULL
               OR t.TransferNumber LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode   LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName   LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems, @SnapshotDate AS SnapshotDate, @TransitAlertDays AS TransitAlertDays
        FROM #Matched;

        SELECT t.TransferID, t.TransferNumber, t.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup,
               t.FromFactoryID, ff.FactoryCode AS FromFactoryCode,
               t.ToFactoryID, ft.FactoryCode AS ToFactoryCode,
               t.TransferStatus, t.ShippedDate, t.ReceivedDate,
               t.TransferQtyKg, t.ShippedQtyKg, t.ReceivedQtyKg, t.PostedQtyKg,
               t.BatchID, b.SnapshotDate AS BatchSnapshotDate, b.ImportedAt AS BatchImportedAt
        FROM #Matched x
        JOIN dbo.fact_Internal_Transfer t ON t.TransferID = x.TransferID
        JOIN dbo.dim_Material m ON m.MaterialID = t.MaterialID
        JOIN dbo.dim_Factory ff ON ff.FactoryID = t.FromFactoryID
        JOIN dbo.dim_Factory ft ON ft.FactoryID = t.ToFactoryID
        JOIN dbo.sys_Import_Batch b ON b.BatchID = t.BatchID
        ORDER BY
            CASE WHEN @SortColumn = N'shippedDate' AND t.ShippedDate IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortColumn = N'receivedDate' AND t.ReceivedDate IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'transferNumber'  THEN t.TransferNumber END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'transferNumber'  THEN t.TransferNumber END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode'    THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode'    THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName'    THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName'    THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'fromFactoryCode' THEN ff.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'fromFactoryCode' THEN ff.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'toFactoryCode'   THEN ft.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'toFactoryCode'   THEN ft.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'transferStatus'  THEN t.TransferStatus END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'transferStatus'  THEN t.TransferStatus END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'shippedDate'     THEN t.ShippedDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'shippedDate'     THEN t.ShippedDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'receivedDate'    THEN t.ReceivedDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'receivedDate'    THEN t.ReceivedDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'shippedQtyKg'    THEN t.ShippedQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'shippedQtyKg'    THEN t.ShippedQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'postedQtyKg'     THEN t.PostedQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'postedQtyKg'     THEN t.PostedQtyKg END DESC,
            t.TransferNumber ASC,
            m.MaterialCode ASC,
            t.TransferID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
