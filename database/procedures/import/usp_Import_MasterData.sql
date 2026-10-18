-- ============================================================================
-- usp_Import_MasterData — ghi một file Master Data trong MỘT transaction (F03a, plan TASK-B04 F1):
--   1. Tạo lần nạp MASTER (sys_Import_Batch).
--   2. Cập nhật theo mã, chưa có thì thêm: dim_Factory, dim_Material, dim_Supplier, dim_Factory_Material (BR-31).
--      Không đụng thuộc tính riêng của web: PIC, DisplayDecimals, LeadTimeDays, IsTracked (AC-02.05). Không xóa dòng nào.
--   3. BR-31a: mã có trong CSDL mà vắng trong file → IsActive = 0; có lại trong file → IsActive = 1 (cả NCC, Q-007 (a)).
--   4. Nhật ký thao tác import.master (GV-09) trong cùng transaction.
-- Lớp Service đã đọc, kiểm file bằng domain validateMasterData; SP chỉ giữ lớp an toàn và trả số đếm thô (G3).
-- @ImportDate là "hôm nay" theo APP_TIMEZONE do ứng dụng truyền vào (G9).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_MasterData
    @Plants        dbo.MasterPlantList     READONLY,
    @Items         dbo.MasterItemList      READONLY,
    @PlantItems    dbo.MasterPlantItemList READONLY,
    @Vendors       dbo.MasterVendorList    READONLY,
    @ImportDate    DATE,
    @FileName      NVARCHAR(255),
    @FileChecksum  NVARCHAR(64),
    @TotalRows     INT,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @ImportDate IS NULL OR @FileName IS NULL OR @TotalRows IS NULL OR @ActorUserID IS NULL
            THROW 50400, N'Thiếu thông tin lần nạp (ngày nạp, tên file, số dòng, người nạp)', 1;

        -- Sheet Plants hoặc Items rỗng mà vẫn ghi thì BR-31a sẽ đánh dấu ngưng dùng toàn bộ nhà máy / NL: chặn.
        IF NOT EXISTS (SELECT 1 FROM @Plants) OR NOT EXISTS (SELECT 1 FROM @Items)
            THROW 50400, N'File Master Data phải có ít nhất một nhà máy (Plants) và một nguyên liệu (Items)', 1;

        IF EXISTS (SELECT 1 FROM @PlantItems x
                   WHERE NOT EXISTS (SELECT 1 FROM @Plants p WHERE p.WarehouseCode = x.WarehouseCode)
                      OR NOT EXISTS (SELECT 1 FROM @Items i WHERE i.MaterialCode = x.MaterialCode))
            THROW 50400, N'Plant Items có mã kho hoặc mã NL không có trong sheet Plants, Items của cùng file', 1;

        BEGIN TRANSACTION;

        -- Hai lần nạp Master cùng lúc: lần sau chờ lần trước xong (khóa ứng dụng, tự nhả khi transaction kết thúc).
        DECLARE @Lock INT;
        EXEC @Lock = sp_getapplock @Resource = N'PremixTrack.Import.MasterData', @LockMode = N'Exclusive',
                                   @LockOwner = N'Transaction', @LockTimeout = 30000;
        IF @Lock < 0
            THROW 50409, N'Đang có một lần nạp Master Data khác, hãy thử lại sau', 1;

        -- Mã kho trong file đang thuộc một nhà máy KHÁC không có trong file → ghi sẽ vấp UNIQUE (WarehouseCode).
        -- Báo rõ mã thay vì để lỗi 2627 chung chung.
        DECLARE @Conflict NVARCHAR(1000) =
            (SELECT STRING_AGG(CAST(p.WarehouseCode + N' (đang thuộc ' + f.FactoryCode + N')' AS NVARCHAR(MAX)), N', ')
             FROM @Plants p
             JOIN dbo.dim_Factory f ON f.WarehouseCode = p.WarehouseCode
             WHERE NOT EXISTS (SELECT 1 FROM @Plants q WHERE q.FactoryCode = f.FactoryCode));
        IF @Conflict IS NOT NULL
        BEGIN
            DECLARE @ConflictMsg NVARCHAR(2048) =
                N'Mã kho đã thuộc nhà máy khác không có trong file: ' + @Conflict + N'. Sửa file hoặc đổi mã kho của nhà máy đó trước';
            THROW 50409, @ConflictMsg, 1;
        END

        DECLARE @Result TABLE (
            Entity      NVARCHAR(20) NOT NULL,
            InFile      INT NOT NULL,
            Inserted    INT NOT NULL,
            Updated     INT NOT NULL,
            Reactivated INT NOT NULL,
            Deactivated INT NOT NULL
        );
        -- OUTPUT deleted.IsActive của câu UPDATE: dòng nào trước đó IsActive = 0 là dòng "bật lại".
        DECLARE @Changed TABLE (WasActive BIT NOT NULL);
        DECLARE @Inserted INT, @Updated INT, @Reactivated INT, @Deactivated INT;

        -- So "có khác không" bằng EXISTS (SELECT cột CSDL EXCEPT SELECT cột file): EXCEPT coi NULL = NULL, và COLLATE
        -- nhị phân để đổi hoa / thường cũng tính là cập nhật (như FE). IsActive = 0 cũng cập nhật để bật lại (BR-31a).

        ---------------------------------------------------------------- 1. Nhà máy (sheet Plants)
        UPDATE f
           SET WarehouseCode = p.WarehouseCode, FactoryName = p.FactoryName, Region = p.Region, PlantType = p.PlantType,
               IsActive = 1
        OUTPUT deleted.IsActive INTO @Changed (WasActive)
          FROM dbo.dim_Factory f
          JOIN @Plants p ON p.FactoryCode = f.FactoryCode
         WHERE f.IsActive = 0
            OR EXISTS (SELECT f.WarehouseCode COLLATE Latin1_General_100_BIN2, f.FactoryName COLLATE Latin1_General_100_BIN2,
                              f.Region COLLATE Latin1_General_100_BIN2, f.PlantType COLLATE Latin1_General_100_BIN2
                       EXCEPT
                       SELECT p.WarehouseCode COLLATE Latin1_General_100_BIN2, p.FactoryName COLLATE Latin1_General_100_BIN2,
                              p.Region COLLATE Latin1_General_100_BIN2, p.PlantType COLLATE Latin1_General_100_BIN2);
        SET @Updated = @@ROWCOUNT;
        SELECT @Reactivated = COUNT(*) FROM @Changed WHERE WasActive = 0;
        DELETE FROM @Changed;

        INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region, PlantType)
        SELECT p.FactoryCode, p.WarehouseCode, p.FactoryName, p.Region, p.PlantType
          FROM @Plants p
         WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory f WHERE f.FactoryCode = p.FactoryCode);
        SET @Inserted = @@ROWCOUNT;

        UPDATE f SET IsActive = 0
          FROM dbo.dim_Factory f
         WHERE f.IsActive = 1 AND NOT EXISTS (SELECT 1 FROM @Plants p WHERE p.FactoryCode = f.FactoryCode);
        SET @Deactivated = @@ROWCOUNT;

        INSERT INTO @Result SELECT N'factories', (SELECT COUNT(*) FROM @Plants), @Inserted, @Updated, @Reactivated, @Deactivated;

        ---------------------------------------------------------------- 2. Nguyên liệu (sheet Items)
        UPDATE m
           SET MaterialName = i.MaterialName, Category = i.Category, MaterialGroup = i.MaterialGroup,
               PackingSpec = i.PackingSpec, BagKg = i.BagKg, ItemType = i.ItemType, IsActive = 1
        OUTPUT deleted.IsActive INTO @Changed (WasActive)
          FROM dbo.dim_Material m
          JOIN @Items i ON i.MaterialCode = m.MaterialCode
         WHERE m.IsActive = 0
            OR EXISTS (SELECT m.MaterialName COLLATE Latin1_General_100_BIN2, m.Category COLLATE Latin1_General_100_BIN2,
                              m.MaterialGroup COLLATE Latin1_General_100_BIN2, m.PackingSpec COLLATE Latin1_General_100_BIN2,
                              m.BagKg, m.ItemType COLLATE Latin1_General_100_BIN2
                       EXCEPT
                       SELECT i.MaterialName COLLATE Latin1_General_100_BIN2, i.Category COLLATE Latin1_General_100_BIN2,
                              i.MaterialGroup COLLATE Latin1_General_100_BIN2, i.PackingSpec COLLATE Latin1_General_100_BIN2,
                              i.BagKg, i.ItemType COLLATE Latin1_General_100_BIN2);
        SET @Updated = @@ROWCOUNT;
        SELECT @Reactivated = COUNT(*) FROM @Changed WHERE WasActive = 0;
        DELETE FROM @Changed;

        INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup, PackingSpec, BagKg, ItemType)
        SELECT i.MaterialCode, i.MaterialName, i.Category, i.MaterialGroup, i.PackingSpec, i.BagKg, i.ItemType
          FROM @Items i
         WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Material m WHERE m.MaterialCode = i.MaterialCode);
        SET @Inserted = @@ROWCOUNT;

        UPDATE m SET IsActive = 0
          FROM dbo.dim_Material m
         WHERE m.IsActive = 1 AND NOT EXISTS (SELECT 1 FROM @Items i WHERE i.MaterialCode = m.MaterialCode);
        SET @Deactivated = @@ROWCOUNT;

        INSERT INTO @Result SELECT N'materials', (SELECT COUNT(*) FROM @Items), @Inserted, @Updated, @Reactivated, @Deactivated;

        ---------------------------------------------------------------- 3. Nhà cung cấp (sheet Vendors)
        UPDATE s
           SET SupplierName = v.SupplierName, VendorGroup = v.VendorGroup, Country = v.Country,
               SupplierType = v.SupplierType, IsActive = 1
        OUTPUT deleted.IsActive INTO @Changed (WasActive)
          FROM dbo.dim_Supplier s
          JOIN @Vendors v ON v.SupplierCode = s.SupplierCode
         WHERE s.IsActive = 0
            OR EXISTS (SELECT s.SupplierName COLLATE Latin1_General_100_BIN2, s.VendorGroup COLLATE Latin1_General_100_BIN2,
                              s.Country COLLATE Latin1_General_100_BIN2, s.SupplierType COLLATE Latin1_General_100_BIN2
                       EXCEPT
                       SELECT v.SupplierName COLLATE Latin1_General_100_BIN2, v.VendorGroup COLLATE Latin1_General_100_BIN2,
                              v.Country COLLATE Latin1_General_100_BIN2, v.SupplierType COLLATE Latin1_General_100_BIN2);
        SET @Updated = @@ROWCOUNT;
        SELECT @Reactivated = COUNT(*) FROM @Changed WHERE WasActive = 0;
        DELETE FROM @Changed;

        INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, VendorGroup, Country, SupplierType)
        SELECT v.SupplierCode, v.SupplierName, v.VendorGroup, v.Country, v.SupplierType
          FROM @Vendors v
         WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierCode = v.SupplierCode);
        SET @Inserted = @@ROWCOUNT;

        -- Q-007 (a): NCC vắng trong file → ngưng dùng, kể cả NCC tự tạo từ PO Pending (BR-21, bước 5).
        UPDATE s SET IsActive = 0
          FROM dbo.dim_Supplier s
         WHERE s.IsActive = 1 AND NOT EXISTS (SELECT 1 FROM @Vendors v WHERE v.SupplierCode = s.SupplierCode);
        SET @Deactivated = @@ROWCOUNT;

        INSERT INTO @Result SELECT N'suppliers', (SELECT COUNT(*) FROM @Vendors), @Inserted, @Updated, @Reactivated, @Deactivated;

        ---------------------------------------------------------------- 4. Cặp nhà máy – NL (sheet Plant Items)
        -- Đổi (mã kho, mã NL) sang khóa số sau khi bước 1–2 đã thêm đủ nhà máy, NL.
        DECLARE @Pairs TABLE (FactoryID INT NOT NULL, MaterialID INT NOT NULL, PRIMARY KEY (FactoryID, MaterialID));
        INSERT INTO @Pairs (FactoryID, MaterialID)
        SELECT f.FactoryID, m.MaterialID
          FROM @PlantItems x
          JOIN dbo.dim_Factory f ON f.WarehouseCode = x.WarehouseCode
          JOIN dbo.dim_Material m ON m.MaterialCode = x.MaterialCode;

        -- Cặp không có thuộc tính nào từ file: "cập nhật" chỉ là bật lại (BR-31a). IsTracked giữ nguyên.
        UPDATE fm SET IsActive = 1
          FROM dbo.dim_Factory_Material fm
          JOIN @Pairs p ON p.FactoryID = fm.FactoryID AND p.MaterialID = fm.MaterialID
         WHERE fm.IsActive = 0;
        SET @Reactivated = @@ROWCOUNT;

        INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID)
        SELECT p.FactoryID, p.MaterialID
          FROM @Pairs p
         WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material fm WHERE fm.FactoryID = p.FactoryID AND fm.MaterialID = p.MaterialID);
        SET @Inserted = @@ROWCOUNT;

        UPDATE fm SET IsActive = 0
          FROM dbo.dim_Factory_Material fm
         WHERE fm.IsActive = 1
           AND NOT EXISTS (SELECT 1 FROM @Pairs p WHERE p.FactoryID = fm.FactoryID AND p.MaterialID = fm.MaterialID);
        SET @Deactivated = @@ROWCOUNT;

        INSERT INTO @Result SELECT N'factoryMaterials', (SELECT COUNT(*) FROM @Pairs), @Inserted, @Reactivated, @Reactivated, @Deactivated;

        ---------------------------------------------------------------- 5. Lần nạp + nhật ký
        INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, FileChecksum, TotalRows, ValidRows, ErrorRows, ImportedBy)
        VALUES (N'MASTER', @ImportDate, @FileName, @FileChecksum, @TotalRows, @TotalRows, 0, @ActorUserID);
        DECLARE @BatchID INT = CAST(SCOPE_IDENTITY() AS INT);

        -- Chi tiết dạng "factories +thêm ~sửa ↑bật lại ↓ngưng; …" để tra cứu; không có dữ liệu bí mật.
        DECLARE @Detail NVARCHAR(1000) = LEFT(N'File ' + @FileName + N'. ' +
            (SELECT STRING_AGG(CAST(Entity + N' +' + CAST(Inserted AS NVARCHAR(10)) + N' ~' + CAST(Updated AS NVARCHAR(10))
                                    + N' ↑' + CAST(Reactivated AS NVARCHAR(10)) + N' ↓' + CAST(Deactivated AS NVARCHAR(10)) AS NVARCHAR(MAX)), N'; ')
             FROM @Result), 1000);
        DECLARE @Key NVARCHAR(100) = CAST(@BatchID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'import.master',
            @EntityType = N'sys_Import_Batch', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;

        SELECT @BatchID AS BatchID, Entity, InFile, Inserted, Updated, Reactivated, Deactivated FROM @Result;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
