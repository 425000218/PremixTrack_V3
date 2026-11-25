-- ============================================================================
-- usp_PurchaseRequest_List — danh sách đề nghị mua, chỉ đọc (F08, US-SUP-07; BR-27, đặc tả 5.8, 6.4).
-- Lọc: @RequestID (một đề nghị, dùng khi đổi trạng thái), @Status, @FactoryID, @MaterialID, khoảng ngày tạo (@DateFrom, @DateTo, gồm cả hai đầu).
-- Tìm: mã đề nghị, số PO đã khớp, mã NL, tên NL. Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó
-- (cùng mẫu usp_Block_List); Service vẫn kiểm lại. Sắp xếp động bằng CASE (không SQL động). SP không tính gợi ý hay trạng thái (G3).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả (dùng để cộng tổng đề nghị SENT của gợi ý).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseRequest_List
    @RequestID   INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @Status      NVARCHAR(10)  = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @DateFrom    DATE          = NULL,
    @DateTo      DATE          = NULL,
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

        SELECT r.RequestID
        INTO #Matched
        FROM dbo.fact_Purchase_Request r
        JOIN dbo.dim_Material m ON m.MaterialID = r.MaterialID
        WHERE (@RequestID IS NULL OR r.RequestID = @RequestID)
          AND (@Status IS NULL OR r.RequestStatus = @Status)
          AND (@FactoryID IS NULL OR r.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR r.MaterialID = @MaterialID)
          AND (@DateFrom IS NULL OR r.RequestDate >= @DateFrom)
          AND (@DateTo IS NULL OR r.RequestDate <= @DateTo)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = r.FactoryID))
          AND (@Pattern IS NULL
               OR r.RequestCode     LIKE @Pattern ESCAPE N'\'
               OR r.MatchedPONumber LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode    LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName    LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT r.RequestID, r.RequestCode, r.RequestDate, r.FactoryID, f.FactoryCode, f.FactoryName,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName AS SupplierShortName,
               r.RequestedQtyKg, r.NeedByDate, r.RequestStatus, r.MatchedPONumber,
               cu.Username AS CreatedByName, r.CreatedAt
        FROM #Matched x
        JOIN dbo.fact_Purchase_Request r ON r.RequestID = x.RequestID
        JOIN dbo.dim_Factory  f  ON f.FactoryID  = r.FactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID = r.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID    = r.CreatedBy
        LEFT JOIN dbo.dim_Supplier s ON s.SupplierID = r.SupplierID
        ORDER BY
            CASE WHEN @SortColumn = N'needByDate' AND r.NeedByDate IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortColumn = N'supplierName' AND s.SupplierName IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestCode'    THEN r.RequestCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestCode'    THEN r.RequestCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestDate'    THEN r.RequestDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestDate'    THEN r.RequestDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'    THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'    THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode'   THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode'   THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName'   THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName'   THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'supplierName'   THEN s.SupplierName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'supplierName'   THEN s.SupplierName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestedQtyKg' THEN r.RequestedQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestedQtyKg' THEN r.RequestedQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'needByDate'     THEN r.NeedByDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'needByDate'     THEN r.NeedByDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'status'         THEN r.RequestStatus END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'status'         THEN r.RequestStatus END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt'      THEN r.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt'      THEN r.CreatedAt END DESC,
            r.RequestID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
