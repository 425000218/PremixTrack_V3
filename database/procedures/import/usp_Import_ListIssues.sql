-- ============================================================================
-- usp_Import_ListIssues — chi tiết một lần nạp và cảnh báo chất lượng của lần nạp đó, chỉ đọc (F03b, US-SUP-08,
-- AC-SUP-08.2, GV-08). Lọc: mã quy tắc (RuleCode). Tìm: chi tiết, mã nhà máy, mã và tên nguyên liệu.
-- Sắp xếp theo cột cho phép (CASE, không SQL động). @Limit NULL = lấy tất cả.
-- Trả BA tập kết quả: (1) đầu lần nạp (rỗng nếu không có BatchID → Service trả 404); (2) TotalItems; (3) các dòng của trang.
-- 14/11/2026 (US-SUP-12): tập (1) thêm FileChecksum để server tìm file gốc đã nạp trước đổi cách đặt tên (thêm cột cuối, không đổi cột cũ).
-- 18/11/2026 (Q-118, AC-SUP-14.24): lần ghi ERP_API không phải lần nạp file nên tập (1) rỗng → 404, không mở được chi tiết hay file gốc theo BatchID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_ListIssues
    @BatchID    INT,
    @Search     NVARCHAR(100) = NULL,
    @RuleCode   NVARCHAR(30)  = NULL,
    @SortColumn NVARCHAR(20)  = N'issueId',
    @SortDesc   BIT           = 0,
    @Offset     INT           = 0,
    @Limit      INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT b.BatchID, b.BatchType, b.SnapshotDate, b.CutoffDate, b.PeriodMonth, b.FileName,
               b.TotalRows, b.ValidRows, b.ErrorRows, u.Username AS ImportedByUsername, u.FullName AS ImportedByName,
               b.ImportedAt, b.Notes, b.FileChecksum
        FROM dbo.sys_Import_Batch b
        JOIN dbo.sys_User u ON u.UserID = b.ImportedBy
        WHERE b.BatchID = @BatchID
          AND b.BatchType <> N'ERP_API';

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT q.IssueID
        INTO #Matched
        FROM dbo.sys_Data_Quality_Issue q
        LEFT JOIN dbo.dim_Factory f ON f.FactoryID = q.FactoryID
        LEFT JOIN dbo.dim_Material m ON m.MaterialID = q.MaterialID
        WHERE q.BatchID = @BatchID
          AND (@RuleCode IS NULL OR q.RuleCode = @RuleCode)
          AND (@Pattern IS NULL
               OR q.Detail LIKE @Pattern ESCAPE N'\'
               OR f.FactoryCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT q.IssueID, q.RuleCode, q.Severity, q.FactoryID, f.FactoryCode, q.MaterialID, m.MaterialCode, m.MaterialName, q.Detail
        FROM #Matched x
        JOIN dbo.sys_Data_Quality_Issue q ON q.IssueID = x.IssueID
        LEFT JOIN dbo.dim_Factory f ON f.FactoryID = q.FactoryID
        LEFT JOIN dbo.dim_Material m ON m.MaterialID = q.MaterialID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'issueId'      THEN q.IssueID END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'issueId'      THEN q.IssueID END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'ruleCode'     THEN q.RuleCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'ruleCode'     THEN q.RuleCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'severity'     THEN q.Severity END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'severity'     THEN q.Severity END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode' THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode' THEN m.MaterialCode END DESC,
            q.IssueID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
