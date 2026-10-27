-- ============================================================================
-- usp_PurchaseNeed_Upsert — đưa một cặp (nhà máy, NL) thiếu nguồn vào danh sách cần mua + nhật ký trong MỘT transaction
-- (F08b, US-SUP-10; đặc tả 5.9; Q-027, Q-028; BR-53). AC-SUP-10.1: chưa có dòng WAITING của cặp → thêm dòng WAITING;
-- AC-SUP-10.2: đã có dòng WAITING → cập nhật lượng và ngày chốt, KHÔNG thêm dòng (chỉ mục duy nhất có lọc UX_Need_Waiting).
-- Lượng thiếu (@ShortageKg, kg nguyên) do Service tính bằng domain tới hết C+28 + mức an toàn (G3): SP không tính, chỉ kiểm > 0.
-- Kiểm dưới SP (lớp an toàn): kg > 0, ngày chốt có, nhà máy và NL còn dùng, cặp đang được gán và theo dõi → sai thì 50400.
-- Đọc dòng WAITING với UPDLOCK, HOLDLOCK nên hai request cùng lúc cho cùng cặp được tuần tự hóa, không tạo hai dòng.
-- Nhật ký (BR-53, cùng khóa {"old":…,"new":…}): 'purchase-need.add' {"old":null,"new":{…}}; 'purchase-need.update' khi thêm lại cặp đang WAITING.
-- Trả MỘT dòng: NeedID, Created (1 = thêm mới, 0 = cập nhật dòng WAITING có sẵn).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_PurchaseNeed_Upsert
    @FactoryID     INT,
    @MaterialID    INT,
    @SnapshotDate  DATE,
    @ShortageKg    DECIMAL(18,0),
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @SnapshotDate IS NULL
            THROW 50400, N'Thiếu ngày chốt dùng để tính lượng thiếu', 1;
        IF @ShortageKg IS NULL OR @ShortageKg <= 0
            THROW 50400, N'Lượng thiếu phải lớn hơn 0', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory f WHERE f.FactoryID = @FactoryID AND f.IsActive = 1)
            THROW 50400, N'Nhà máy không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Material m WHERE m.MaterialID = @MaterialID AND m.IsActive = 1)
            THROW 50400, N'Nguyên liệu không tồn tại hoặc đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material fm
                       WHERE fm.FactoryID = @FactoryID AND fm.MaterialID = @MaterialID AND fm.IsActive = 1)
            THROW 50400, N'Nguyên liệu chưa được gán cho nhà máy này', 1;

        BEGIN TRANSACTION;

        DECLARE @NeedID INT, @OldKg DECIMAL(18,0), @OldSnapshot DATE, @Created BIT, @Action NVARCHAR(50);
        SELECT @NeedID = n.NeedID, @OldKg = n.ShortageKg, @OldSnapshot = n.SnapshotDate
        FROM dbo.fact_Purchase_Need n WITH (UPDLOCK, HOLDLOCK)
        WHERE n.FactoryID = @FactoryID AND n.MaterialID = @MaterialID AND n.NeedStatus = N'WAITING';

        DECLARE @OldJson NVARCHAR(MAX), @NewJson NVARCHAR(MAX);
        IF @NeedID IS NULL
        BEGIN
            INSERT INTO dbo.fact_Purchase_Need (FactoryID, MaterialID, SnapshotDate, ShortageKg, CreatedBy)
            VALUES (@FactoryID, @MaterialID, @SnapshotDate, @ShortageKg, @ActorUserID);
            SET @NeedID = CAST(SCOPE_IDENTITY() AS INT);
            SET @Created = 1;
            SET @Action = N'purchase-need.add';
            SET @OldJson = N'null';
            SET @NewJson = (SELECT @FactoryID AS factoryId, @MaterialID AS materialId, @SnapshotDate AS snapshotDate, @ShortageKg AS shortageKg
                            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        END
        ELSE
        BEGIN
            UPDATE dbo.fact_Purchase_Need SET SnapshotDate = @SnapshotDate, ShortageKg = @ShortageKg WHERE NeedID = @NeedID;
            SET @Created = 0;
            SET @Action = N'purchase-need.update';
            SET @OldJson = (SELECT @OldSnapshot AS snapshotDate, @OldKg AS shortageKg FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @NewJson = (SELECT @SnapshotDate AS snapshotDate, @ShortageKg AS shortageKg FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        END;

        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@NeedID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = @Action,
            @EntityType = N'fact_Purchase_Need', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @NeedID AS NeedID, @Created AS Created;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
