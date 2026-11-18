-- ============================================================================
-- usp_Import_ListBatches — lịch sử nạp: danh sách lần nạp, chỉ đọc (F03b, US-SUP-08, AC-SUP-08.1, GV-08).
-- Lọc: loại file, khoảng ngày chốt, người nạp (tên đăng nhập, khớp đúng). Tìm: tên file, tên đăng nhập, họ tên người nạp.
-- Sắp xếp theo cột cho phép (CASE, không SQL động); mặc định lần nạp mới nhất trước. @Limit NULL = lấy tất cả.
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. IssueCount = số cảnh báo chất lượng của lần nạp.
-- SP chỉ trả dữ liệu thô; không tính "tỉ lệ lỗi" hay nhãn hiển thị (G3).
-- Luôn ẩn lần ghi ERP_API, kể cả khi lọc đúng loại này: đó không phải lần nạp file (Q-118, AC-SUP-14.24).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_ListBatches
    @Search       NVARCHAR(100) = NULL,
    @BatchType    NVARCHAR(12)  = NULL,
    @SnapshotFrom DATE          = NULL,
    @SnapshotTo   DATE          = NULL,
    @ImportedBy   NVARCHAR(50)  = NULL,
    @SortColumn   NVARCHAR(20)  = N'importedAt',
    @SortDesc     BIT           = 1,
    @Offset       INT           = 0,
    @Limit        INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT b.BatchID
        INTO #Matched
        FROM dbo.sys_Import_Batch b
        JOIN dbo.sys_User u ON u.UserID = b.ImportedBy
        WHERE b.BatchType <> N'ERP_API'
          AND (@BatchType IS NULL OR b.BatchType = @BatchType)
          AND (@SnapshotFrom IS NULL OR b.SnapshotDate >= @SnapshotFrom)
          AND (@SnapshotTo IS NULL OR b.SnapshotDate <= @SnapshotTo)
          AND (@ImportedBy IS NULL OR u.Username = @ImportedBy)
          AND (@Pattern IS NULL
               OR b.FileName LIKE @Pattern ESCAPE N'\'
               OR u.Username LIKE @Pattern ESCAPE N'\'
               OR u.FullName LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT b.BatchID, b.BatchType, b.SnapshotDate, b.CutoffDate, b.PeriodMonth, b.FileName,
               b.TotalRows, b.ValidRows, b.ErrorRows, u.Username AS ImportedByUsername, u.FullName AS ImportedByName,
               b.ImportedAt, b.Notes,
               (SELECT COUNT(*) FROM dbo.sys_Data_Quality_Issue q WHERE q.BatchID = b.BatchID) AS IssueCount
        FROM #Matched x
        JOIN dbo.sys_Import_Batch b ON b.BatchID = x.BatchID
        JOIN dbo.sys_User u ON u.UserID = b.ImportedBy
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'batchId'      THEN b.BatchID END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'batchId'      THEN b.BatchID END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'batchType'    THEN b.BatchType END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'batchType'    THEN b.BatchType END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'snapshotDate' THEN b.SnapshotDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'snapshotDate' THEN b.SnapshotDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'fileName'     THEN b.FileName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'fileName'     THEN b.FileName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'totalRows'    THEN b.TotalRows END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'totalRows'    THEN b.TotalRows END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'validRows'    THEN b.ValidRows END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'validRows'    THEN b.ValidRows END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'errorRows'    THEN b.ErrorRows END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'errorRows'    THEN b.ErrorRows END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'importedBy'   THEN u.Username END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'importedBy'   THEN u.Username END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'importedAt'   THEN b.ImportedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'importedAt'   THEN b.ImportedAt END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'issueCount'
                 THEN (SELECT COUNT(*) FROM dbo.sys_Data_Quality_Issue q WHERE q.BatchID = b.BatchID) END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'issueCount'
                 THEN (SELECT COUNT(*) FROM dbo.sys_Data_Quality_Issue q WHERE q.BatchID = b.BatchID) END DESC,
            b.BatchID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
