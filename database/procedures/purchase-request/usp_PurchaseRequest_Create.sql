-- ============================================================================
-- usp_PurchaseRequest_Create — tạo các đề nghị mua + nhật ký trong MỘT transaction (F08, US-SUP-07; BR-27, BR-53, đặc tả 5.8).
-- Nhận TVP @Lines (mỗi dòng một cặp nhà máy – nguyên liệu). MỘT dòng lỗi → ném 50400, không ghi dòng nào (transaction hoàn tác).
-- Kiểm dưới SP (lớp an toàn; Service đã kiểm bằng domain parseCreateBody): kg > 0, ngày cần ≥ ngày tạo, nhà máy và NL còn dùng,
-- cặp đang được gán, NCC (nếu có) còn dùng. Trạng thái luôn là SENT (mặc định của cột).
-- Mã: 'PR' + yyMMdd của @RequestDate + '-' + số thứ tự trong ngày (tối thiểu 3 chữ số), như domain generateRequestCode / nextSequence;
-- test:db đối chiếu hai bên. Số thứ tự kế tiếp đọc dưới khóa dải (UPDLOCK, HOLDLOCK) trên chỉ mục UQ_Req_Code của đúng tiền tố
-- ngày nên hai request cùng lúc được tuần tự hóa, không trùng mã; trùng khóa hiếm hoi còn lại (2627) filter đổi thành 409.
-- @RequestDate do ứng dụng truyền (AppClock, G9), SP không đọc giờ hệ thống làm ngày nghiệp vụ.
-- Nhật ký 'purchase-request.create' mỗi đề nghị, cùng transaction, Detail theo BR-53: {"old":null,"new":{…}} (tên trường theo cột, camelCase).
-- Trả các dòng (RequestID, RequestCode) theo thứ tự Seq.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseRequest_Create
    @Lines         dbo.PurchaseRequestLineList READONLY,
    @RequestDate   DATE,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @RequestDate IS NULL
            THROW 50400, N'Thiếu ngày tạo đề nghị', 1;
        IF NOT EXISTS (SELECT 1 FROM @Lines)
            THROW 50400, N'Không có dòng đề nghị nào', 1;

        BEGIN TRANSACTION;

        DECLARE @Bad INT, @Msg NVARCHAR(300);

        SELECT TOP (1) @Bad = Seq FROM @Lines WHERE RequestedQtyKg <= 0 ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': số kg phải lớn hơn 0';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = Seq FROM @Lines WHERE NeedByDate IS NOT NULL AND NeedByDate < @RequestDate ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': ngày cần không được trước ngày tạo';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = l.Seq
        FROM @Lines l
        WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory f WHERE f.FactoryID = l.FactoryID AND f.IsActive = 1)
        ORDER BY l.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': nhà máy không tồn tại hoặc đã ngừng dùng';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = l.Seq
        FROM @Lines l
        WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Material m WHERE m.MaterialID = l.MaterialID AND m.IsActive = 1)
        ORDER BY l.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': nguyên liệu không tồn tại hoặc đã ngừng dùng';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = l.Seq
        FROM @Lines l
        WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material fm
                          WHERE fm.FactoryID = l.FactoryID AND fm.MaterialID = l.MaterialID AND fm.IsActive = 1)
        ORDER BY l.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': nguyên liệu chưa được gán cho nhà máy này';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = l.Seq
        FROM @Lines l
        WHERE l.SupplierID IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierID = l.SupplierID AND s.IsActive = 1)
        ORDER BY l.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Dòng ' + CAST(@Bad AS NVARCHAR(10)) + N': nhà cung cấp không tồn tại hoặc đã ngừng dùng';
            THROW 50400, @Msg, 1;
        END;

        -- Số thứ tự kế tiếp trong ngày, đọc dưới khóa dải của đúng tiền tố ngày.
        DECLARE @Prefix NVARCHAR(10) = N'PR' + CONVERT(NVARCHAR(6), @RequestDate, 12) + N'-';
        DECLARE @MaxSeq INT = (
            SELECT MAX(TRY_CAST(SUBSTRING(r.RequestCode, LEN(@Prefix) + 1, 10) AS INT))
            FROM dbo.fact_Purchase_Request r WITH (UPDLOCK, HOLDLOCK)
            WHERE r.RequestCode LIKE @Prefix + N'%');
        SET @MaxSeq = ISNULL(@MaxSeq, 0);

        CREATE TABLE #Created (RequestID INT NOT NULL PRIMARY KEY, RequestCode NVARCHAR(30) NOT NULL);

        INSERT INTO dbo.fact_Purchase_Request (RequestCode, RequestDate, FactoryID, MaterialID, SupplierID, RequestedQtyKg, NeedByDate, CreatedBy)
        OUTPUT inserted.RequestID, inserted.RequestCode INTO #Created (RequestID, RequestCode)
        SELECT @Prefix + CASE WHEN n.No < 1000 THEN RIGHT(N'00' + CAST(n.No AS NVARCHAR(10)), 3) ELSE CAST(n.No AS NVARCHAR(10)) END,
               @RequestDate, n.FactoryID, n.MaterialID, n.SupplierID, n.RequestedQtyKg, n.NeedByDate, @ActorUserID
        FROM (SELECT l.*, @MaxSeq + ROW_NUMBER() OVER (ORDER BY l.Seq) AS No FROM @Lines l) n
        ORDER BY n.Seq;

        -- Nhật ký từng đề nghị (BR-53), cùng transaction.
        DECLARE @Id INT = (SELECT MIN(RequestID) FROM #Created);
        WHILE @Id IS NOT NULL
        BEGIN
            DECLARE @NewJson NVARCHAR(MAX) = (
                SELECT r.RequestCode AS requestCode, CONVERT(NVARCHAR(10), r.RequestDate, 23) AS requestDate,
                       r.FactoryID AS factoryId, r.MaterialID AS materialId, r.SupplierID AS supplierId,
                       r.RequestedQtyKg AS requestedQtyKg, CONVERT(NVARCHAR(10), r.NeedByDate, 23) AS needByDate,
                       r.RequestStatus AS requestStatus
                FROM dbo.fact_Purchase_Request r WHERE r.RequestID = @Id
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":null,"new":' + @NewJson + N'}' AS NVARCHAR(1000));
            DECLARE @Key NVARCHAR(100) = CAST(@Id AS NVARCHAR(100));
            EXEC dbo.usp_Audit_Write
                @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'purchase-request.create',
                @EntityType = N'fact_Purchase_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;
            SET @Id = (SELECT MIN(RequestID) FROM #Created WHERE RequestID > @Id);
        END;

        COMMIT TRANSACTION;
        SELECT RequestID, RequestCode FROM #Created ORDER BY RequestID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
