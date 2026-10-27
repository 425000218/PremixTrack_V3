-- ============================================================================
-- usp_Audit_List — xem nhật ký thao tác có lọc, tìm, sắp xếp, phân trang (F01c / M09, đặc tả E.2, GV-08, AC-ADM-03.1).
-- CHỈ ĐỌC sys_Audit_Log (bảng chỉ thêm dòng, G2a). Trả HAI tập: (1) TotalItems; (2) các dòng của trang.
-- Quyền audit.view kiểm ở Guard. Detail đã được ghi không có mật khẩu, token, hash (usp_Audit_Write).
-- @FromUtc / @ToUtc: khoảng thời điểm UTC [từ, đến) — lớp Service đổi "từ ngày, đến ngày" theo APP_TIMEZONE (G9).
-- @Action, @EntityType: khớp phần đầu (vd 'user' khớp user.create, user.delete). @Search: tên đăng nhập, hành động,
-- đối tượng, khóa đối tượng, chi tiết. Ký tự đại diện của LIKE (%, _, [) trong từ khóa được thoát.
-- @SortColumn do lớp Controller kiểm theo danh sách cho phép; giá trị lạ rơi về sắp theo thời điểm. @Limit NULL = tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Audit_List
    @Search     NVARCHAR(100) = NULL,
    @UserID     INT           = NULL,
    @Action     NVARCHAR(50)  = NULL,
    @EntityType NVARCHAR(50)  = NULL,
    @Result     NVARCHAR(10)  = NULL,
    @FromUtc    DATETIME2(0)  = NULL,
    @ToUtc      DATETIME2(0)  = NULL,
    @SortColumn NVARCHAR(20)  = N'occurredAt',
    @SortDesc   BIT           = 1,
    @Offset     INT           = 0,
    @Limit      INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @SearchPattern NVARCHAR(400) = NULL, @ActionPattern NVARCHAR(400) = NULL, @EntityPattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @SearchPattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';
        IF @Action IS NOT NULL AND LEN(@Action) > 0
            SET @ActionPattern = REPLACE(REPLACE(REPLACE(REPLACE(@Action, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';
        IF @EntityType IS NOT NULL AND LEN(@EntityType) > 0
            SET @EntityPattern = REPLACE(REPLACE(REPLACE(REPLACE(@EntityType, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT a.AuditID
        INTO #Matched
        FROM dbo.sys_Audit_Log a
        WHERE (@UserID IS NULL OR a.UserID = @UserID)
          AND (@Result IS NULL OR a.Result = @Result)
          AND (@FromUtc IS NULL OR a.OccurredAt >= @FromUtc)
          AND (@ToUtc IS NULL OR a.OccurredAt < @ToUtc)
          AND (@ActionPattern IS NULL OR a.Action LIKE @ActionPattern ESCAPE N'\')
          AND (@EntityPattern IS NULL OR a.EntityType LIKE @EntityPattern ESCAPE N'\')
          AND (@SearchPattern IS NULL
               OR a.Username   LIKE @SearchPattern ESCAPE N'\'
               OR a.Action     LIKE @SearchPattern ESCAPE N'\'
               OR a.EntityType LIKE @SearchPattern ESCAPE N'\'
               OR a.EntityKey  LIKE @SearchPattern ESCAPE N'\'
               OR a.Detail     LIKE @SearchPattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT a.AuditID, a.OccurredAt, a.UserID, a.Username, a.Action, a.EntityType, a.EntityKey, a.Result, a.Detail, a.IpAddress
        FROM #Matched m
        JOIN dbo.sys_Audit_Log a ON a.AuditID = m.AuditID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'username'   THEN a.Username END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'username'   THEN a.Username END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'action'     THEN a.Action END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'action'     THEN a.Action END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'entityType' THEN a.EntityType END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'entityType' THEN a.EntityType END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'result'     THEN a.Result END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'result'     THEN a.Result END DESC,
            CASE WHEN @SortDesc = 0 THEN a.OccurredAt END ASC,
            CASE WHEN @SortDesc = 1 THEN a.OccurredAt END DESC,
            CASE WHEN @SortDesc = 0 THEN a.AuditID END ASC,
            CASE WHEN @SortDesc = 1 THEN a.AuditID END DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
