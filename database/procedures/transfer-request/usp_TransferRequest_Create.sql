-- ============================================================================
-- usp_TransferRequest_Create — tạo MỘT đề nghị điều chuyển + nhật ký trong MỘT transaction (F09, US-SUP-13; BR-63, BR-64, BR-53).
-- Kiểm dưới SP (lớp an toàn; Service đã tính lại lượng dư bằng domain trước khi gọi, BR-60, BR-63 — SP KHÔNG tính dư, G3):
--   kg > 0; ngày cần ≥ ngày tạo; nhà máy cho khác nhà máy nhận; hai nhà máy và nguyên liệu còn dùng; CẢ HAI cặp (nhà máy, NL) đang theo dõi
--   (IsTracked = 1, IsActive = 1). Sai → 50400, không ghi gì. Trạng thái luôn là SENT (mặc định của cột).
-- Mã: 'TR' + yyMMdd của @RequestDate + '-' + số thứ tự trong ngày (tối thiểu 3 chữ số), cùng cách usp_PurchaseRequest_Create.
-- Số thứ tự kế tiếp đọc dưới khóa dải (UPDLOCK, HOLDLOCK) trên chỉ mục UQ_TrReq_Code của đúng tiền tố ngày, nên hai request cùng lúc
-- được tuần tự hóa, không trùng mã; trùng khóa hiếm hoi còn lại (2627) filter đổi thành 409.
-- @RequestDate do ứng dụng truyền (AppClock, G9), SP không đọc giờ hệ thống làm ngày nghiệp vụ. Ngày cần mặc định (hôm nay + TransferLeadDays,
-- BR-64) do Service tính và truyền vào @NeedByDate.
-- Nhật ký 'transfer-request.create', Detail theo BR-53: {"old":null,"new":{…}} (tên trường theo cột, camelCase).
-- Trả MỘT dòng: TransferRequestID, RequestCode.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_Create
    @RequestDate    DATE,
    @FromFactoryID  INT,
    @ToFactoryID    INT,
    @MaterialID     INT,
    @RequestedQtyKg DECIMAL(18,0),
    @NeedByDate     DATE,
    @ActorUserID    INT,
    @ActorUsername  NVARCHAR(50),
    @IpAddress      NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @RequestDate IS NULL
            THROW 50400, N'Thiếu ngày tạo đề nghị', 1;
        IF @FromFactoryID IS NULL OR @ToFactoryID IS NULL OR @MaterialID IS NULL
            THROW 50400, N'Thiếu nhà máy cho, nhà máy nhận hoặc nguyên liệu', 1;
        IF @RequestedQtyKg IS NULL OR @RequestedQtyKg <= 0
            THROW 50400, N'Số kg phải lớn hơn 0', 1;
        IF @NeedByDate IS NULL OR @NeedByDate < @RequestDate
            THROW 50400, N'Ngày cần không được trước ngày tạo', 1;
        IF @FromFactoryID = @ToFactoryID
            THROW 50400, N'Nhà máy cho phải khác nhà máy nhận', 1;

        BEGIN TRANSACTION;

        IF (SELECT COUNT(*) FROM dbo.dim_Factory WHERE FactoryID IN (@FromFactoryID, @ToFactoryID) AND IsActive = 1) < 2
            THROW 50400, N'Nhà máy không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1)
            THROW 50400, N'Nguyên liệu không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material
                       WHERE FactoryID = @FromFactoryID AND MaterialID = @MaterialID AND IsTracked = 1 AND IsActive = 1)
            THROW 50400, N'Nguyên liệu không được theo dõi ở nhà máy cho', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material
                       WHERE FactoryID = @ToFactoryID AND MaterialID = @MaterialID AND IsTracked = 1 AND IsActive = 1)
            THROW 50400, N'Nguyên liệu không được theo dõi ở nhà máy nhận', 1;

        -- Số thứ tự kế tiếp trong ngày, đọc dưới khóa dải của đúng tiền tố ngày.
        DECLARE @Prefix NVARCHAR(10) = N'TR' + CONVERT(NVARCHAR(6), @RequestDate, 12) + N'-';
        DECLARE @MaxSeq INT = (
            SELECT MAX(TRY_CAST(SUBSTRING(r.RequestCode, LEN(@Prefix) + 1, 10) AS INT))
            FROM dbo.fact_Transfer_Request r WITH (UPDLOCK, HOLDLOCK)
            WHERE r.RequestCode LIKE @Prefix + N'%');
        DECLARE @No INT = ISNULL(@MaxSeq, 0) + 1;
        DECLARE @Code NVARCHAR(30) =
            @Prefix + CASE WHEN @No < 1000 THEN RIGHT(N'00' + CAST(@No AS NVARCHAR(10)), 3) ELSE CAST(@No AS NVARCHAR(10)) END;

        INSERT INTO dbo.fact_Transfer_Request
            (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, CreatedBy)
        VALUES
            (@Code, @RequestDate, @FromFactoryID, @ToFactoryID, @MaterialID, @RequestedQtyKg, @NeedByDate, @ActorUserID);
        DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

        -- Nhật ký (BR-53), cùng transaction.
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT r.RequestCode AS requestCode, CONVERT(NVARCHAR(10), r.RequestDate, 23) AS requestDate,
                   r.FromFactoryID AS fromFactoryId, r.ToFactoryID AS toFactoryId, r.MaterialID AS materialId,
                   r.RequestedQtyKg AS requestedQtyKg, CONVERT(NVARCHAR(10), r.NeedByDate, 23) AS needByDate,
                   r.RequestStatus AS requestStatus
            FROM dbo.fact_Transfer_Request r WHERE r.TransferRequestID = @Id
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":null,"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@Id AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'transfer-request.create',
            @EntityType = N'fact_Transfer_Request', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @Id AS TransferRequestID, @Code AS RequestCode;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
