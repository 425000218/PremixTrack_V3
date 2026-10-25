-- ============================================================================
-- usp_Block_Create — khóa hàng: kiểm BR-28a rồi tạo lệnh + nhật ký trong MỘT transaction (F06, BR-28, BR-28a, BR-53).
-- BR-28a: tổng lệnh còn đang khóa của cặp (chưa mở, hoặc mở sau ngày chốt mới nhất) + lệnh mới không được vượt SOH của
-- cặp ở ngày chốt mới nhất. Kiểm và ghi PHẢI cùng khối giữ khóa để hai lệnh khóa đến cùng lúc không cùng thấy "còn chỗ":
-- UPDLOCK, HOLDLOCK trên dòng cặp dim_Factory_Material (tuần tự hóa kể cả khi cặp chưa có lệnh nào) và trên các lệnh của cặp.
-- Phép trừ "SOH − tổng đang khóa" là bản ở mức dữ liệu của domain/blockRules.ts (exceedsStock, công thức chuẩn); test:db đối chiếu
-- hai bên cùng đáp án. Lỗi nghiệp vụ chỉ THROW 504xx: số kg tối đa nằm trong câu thông báo của 50400.
-- Chưa có dòng SOH của cặp ở ngày chốt mới nhất → không khóa (50400). Nhà máy, NL, cặp phải có và còn dùng (50400).
-- Nhật ký 'block.create' cùng transaction, Detail theo BR-53: {"old":null,"new":{…}} (tên trường theo cột, camelCase).
-- Trả MỘT dòng: BlockID. Ngày chốt mới nhất = ngày lớn nhất có dòng On Hand (cùng usp_Position_ListSnapshotDates).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Block_Create
    @FactoryID     INT,
    @MaterialID    INT,
    @BlockedQtyKg  DECIMAL(18,0),
    @Reason        NVARCHAR(250) = NULL,
    @StartDate     DATE,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @BlockedQtyKg IS NULL OR @BlockedQtyKg <= 0
            THROW 50400, N'Số kg khóa phải lớn hơn 0', 1;

        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory WHERE FactoryID = @FactoryID AND IsActive = 1)
            THROW 50400, N'Nhà máy không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1)
            THROW 50400, N'Nguyên liệu không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material WITH (UPDLOCK, HOLDLOCK)
                       WHERE FactoryID = @FactoryID AND MaterialID = @MaterialID AND IsActive = 1)
            THROW 50400, N'Nguyên liệu chưa được gán cho nhà máy này', 1;

        DECLARE @Latest DATE = (SELECT MAX(SnapshotDate) FROM dbo.fact_Inventory_SOH);
        DECLARE @Soh DECIMAL(18,0) = (
            SELECT s.SohQtyKg FROM dbo.fact_Inventory_SOH s
            WHERE s.SnapshotDate = @Latest AND s.FactoryID = @FactoryID AND s.MaterialID = @MaterialID);
        IF @Soh IS NULL
            THROW 50400, N'Chưa có số tồn (SOH) của nguyên liệu này tại nhà máy ở ngày chốt mới nhất: không khóa được', 1;

        DECLARE @Active DECIMAL(18,0) = (
            SELECT ISNULL(SUM(b.BlockedQtyKg), 0)
            FROM dbo.fact_Inventory_Block b WITH (UPDLOCK, HOLDLOCK)
            WHERE b.FactoryID = @FactoryID AND b.MaterialID = @MaterialID
              AND (b.EndDate IS NULL OR b.EndDate > @Latest));
        DECLARE @Max DECIMAL(18,0) = CASE WHEN @Soh - @Active > 0 THEN @Soh - @Active ELSE 0 END;
        IF @BlockedQtyKg > @Max
        BEGIN
            DECLARE @Msg NVARCHAR(300) = N'Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: ' + CAST(@Max AS NVARCHAR(20)) + N' kg';
            THROW 50400, @Msg, 1;
        END;

        DECLARE @Reason2 NVARCHAR(250) = NULLIF(LTRIM(RTRIM(@Reason)), N'');
        INSERT INTO dbo.fact_Inventory_Block (FactoryID, MaterialID, BlockedQtyKg, Reason, StartDate, CreatedBy)
        VALUES (@FactoryID, @MaterialID, @BlockedQtyKg, @Reason2, @StartDate, @ActorUserID);
        DECLARE @BlockID INT = SCOPE_IDENTITY();

        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @BlockedQtyKg AS blockedQtyKg,
                   @Reason2 AS reason, CONVERT(NVARCHAR(10), @StartDate, 23) AS startDate, CAST(NULL AS NVARCHAR(10)) AS endDate
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":null,"new":' + @NewJson + N'}';
        -- BR-53: quá 1000 ký tự thì bỏ lý do, giữ phần tóm tắt.
        IF LEN(@Detail) > 1000
        BEGIN
            SET @NewJson = (
                SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @BlockedQtyKg AS blockedQtyKg,
                       CONVERT(NVARCHAR(10), @StartDate, 23) AS startDate, CAST(NULL AS NVARCHAR(10)) AS endDate
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @Detail = N'{"old":null,"new":' + @NewJson + N'}';
        END;
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@BlockID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'block.create',
            @EntityType = N'fact_Inventory_Block', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail2, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @BlockID AS BlockID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
