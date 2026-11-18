-- ============================================================================
-- usp_TransferRequest_List — danh sách đề nghị điều chuyển, chỉ đọc (F09, US-SUP-13; BR-63, BR-66, AC-SUP-13.9, AC-SUP-13.10).
-- Lọc: @TransferRequestID (một đề nghị, dùng khi đổi trạng thái, xác nhận khớp TO), @Status, @FromFactoryID (nhà máy cho), @ToFactoryID
-- (nhà máy nhận), @FactoryID (nhà máy là bên cho HOẶC bên nhận: mục "đề nghị đang gửi" của chi tiết cặp), @MaterialID, khoảng ngày tạo
-- (@DateFrom, @DateTo, gồm cả hai đầu). Tìm: mã đề nghị, số TO đã khớp, mã NL, tên NL.
-- Phạm vi nhà máy (G5, BR-66): @OnlyUserID khác NULL → chỉ đề nghị có nhà máy cho HOẶC nhà máy nhận thuộc nhà máy gán cho tài khoản đó
-- (cùng mẫu usp_Transfer_List). Service vẫn kiểm lại; mở một đề nghị ngoài phạm vi → 403 do Service (nạp bằng @OnlyUserID = NULL rồi so).
-- Sắp xếp động bằng CASE (không SQL động). SP không tính tuổi đề nghị hay gợi ý nào (G3): tuổi tính ở giao diện từ RequestDate.
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả (cho phân trang "Tất cả").
-- 18/11/2026 (US-SUP-14): tập (2) thêm cột cuối PlannedShipDate, sắp xếp thêm 'plannedShipDate' (dòng chưa có ngày xếp cuối); cột cũ không đổi.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_List
    @TransferRequestID INT           = NULL,
    @Search            NVARCHAR(100) = NULL,
    @Status            NVARCHAR(10)  = NULL,
    @FromFactoryID     INT           = NULL,
    @ToFactoryID       INT           = NULL,
    @FactoryID         INT           = NULL,
    @MaterialID        INT           = NULL,
    @DateFrom          DATE          = NULL,
    @DateTo            DATE          = NULL,
    @OnlyUserID        INT           = NULL,
    @SortColumn        NVARCHAR(30)  = N'createdAt',
    @SortDesc          BIT           = 1,
    @Offset            INT           = 0,
    @Limit             INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT r.TransferRequestID
        INTO #Matched
        FROM dbo.fact_Transfer_Request r
        JOIN dbo.dim_Material m ON m.MaterialID = r.MaterialID
        WHERE (@TransferRequestID IS NULL OR r.TransferRequestID = @TransferRequestID)
          AND (@Status IS NULL OR r.RequestStatus = @Status)
          AND (@FromFactoryID IS NULL OR r.FromFactoryID = @FromFactoryID)
          AND (@ToFactoryID IS NULL OR r.ToFactoryID = @ToFactoryID)
          AND (@FactoryID IS NULL OR r.FromFactoryID = @FactoryID OR r.ToFactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR r.MaterialID = @MaterialID)
          AND (@DateFrom IS NULL OR r.RequestDate >= @DateFrom)
          AND (@DateTo IS NULL OR r.RequestDate <= @DateTo)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID
                  AND (uf.FactoryID = r.FromFactoryID OR uf.FactoryID = r.ToFactoryID)))
          AND (@Pattern IS NULL
               OR r.RequestCode           LIKE @Pattern ESCAPE N'\'
               OR r.MatchedTransferNumber LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode          LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName          LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT r.TransferRequestID, r.RequestCode, r.RequestDate,
               r.FromFactoryID, ff.FactoryCode AS FromFactoryCode, ff.FactoryName AS FromFactoryName,
               r.ToFactoryID,   ft.FactoryCode AS ToFactoryCode,   ft.FactoryName AS ToFactoryName,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.RequestedQtyKg, r.NeedByDate, r.RequestStatus, r.MatchedTransferNumber,
               cu.Username AS CreatedByName, r.CreatedAt,
               r.PlannedShipDate
        FROM #Matched x
        JOIN dbo.fact_Transfer_Request r ON r.TransferRequestID = x.TransferRequestID
        JOIN dbo.dim_Factory  ff ON ff.FactoryID  = r.FromFactoryID
        JOIN dbo.dim_Factory  ft ON ft.FactoryID  = r.ToFactoryID
        JOIN dbo.dim_Material m  ON m.MaterialID  = r.MaterialID
        JOIN dbo.sys_User     cu ON cu.UserID     = r.CreatedBy
        ORDER BY
            CASE WHEN @SortColumn = N'matchedTransferNumber' AND r.MatchedTransferNumber IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortColumn = N'plannedShipDate' AND r.PlannedShipDate IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'plannedShipDate'        THEN r.PlannedShipDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'plannedShipDate'        THEN r.PlannedShipDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestCode'            THEN r.RequestCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestCode'            THEN r.RequestCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestDate'            THEN r.RequestDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestDate'            THEN r.RequestDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'fromFactoryCode'        THEN ff.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'fromFactoryCode'        THEN ff.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'toFactoryCode'          THEN ft.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'toFactoryCode'          THEN ft.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode'           THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode'           THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName'           THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName'           THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'requestedQtyKg'         THEN r.RequestedQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'requestedQtyKg'         THEN r.RequestedQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'needByDate'             THEN r.NeedByDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'needByDate'             THEN r.NeedByDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'status'                 THEN r.RequestStatus END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'status'                 THEN r.RequestStatus END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'matchedTransferNumber'  THEN r.MatchedTransferNumber END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'matchedTransferNumber'  THEN r.MatchedTransferNumber END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt'              THEN r.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt'              THEN r.CreatedAt END DESC,
            r.TransferRequestID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
