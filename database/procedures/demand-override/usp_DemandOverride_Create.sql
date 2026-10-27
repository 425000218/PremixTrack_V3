-- ============================================================================
-- usp_DemandOverride_Create — thêm MỘT dòng nhu cầu tháng sửa tay hoặc "bỏ sửa tay" (F04b, US-LOC-03; BR-05a, BR-05b, BR-53).
-- fact_Demand_Override chỉ THÊM dòng (G2a): mỗi lần sửa hoặc bỏ là một dòng mới, không UPDATE, không DELETE; "bỏ sửa tay" và
-- "Dùng Forecast mới" là dòng có @DemandQtyKg = NULL. Dòng ghi cùng nhật ký 'demand-override.create' trong MỘT transaction.
-- Quy tắc về tháng được sửa, ngày áp dụng mặc định, "không sớm hơn lần sửa trước", "bỏ khi chưa có số sửa tay" nằm ở
-- domain/overrideRules.ts (checkNewOverride, G3); SP chỉ giữ ràng buộc dữ liệu: cặp không có (50404), NM, NL, cặp ngừng dùng (50400), kg >= 0 hoặc NULL,
-- lý do không rỗng, tháng là ngày 1, ngày áp dụng nằm trong tháng (cùng CK_DemOv_* của schema, để báo 50400 thay vì lỗi 547).
-- Khóa UPDLOCK, HOLDLOCK trên dòng cặp dim_Factory_Material để hai lần sửa đến cùng lúc ghi tuần tự (kể cả cặp chưa có dòng nào).
-- Nhật ký BR-53: Detail = {"old":{…}|null,"new":{…}}; old = dòng mới nhất của (cặp, tháng) trước khi thêm (EffectiveDate, rồi
-- OverrideID lớn nhất — cùng quy tắc chọn dòng của domain/demandOverride.ts), tên trường theo cột (camelCase). Quá 1000 ký tự thì
-- bỏ lý do khỏi JSON (lý do vẫn nằm trong bảng).
-- Trả MỘT dòng: OverrideID. Lỗi nghiệp vụ chỉ THROW 50400 / 50404 (G7).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DemandOverride_Create
    @FactoryID     INT,
    @MaterialID    INT,
    @PeriodMonth   DATE,
    @EffectiveDate DATE,
    @DemandQtyKg   DECIMAL(18,0) = NULL,
    @Reason        NVARCHAR(250),
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @Reason2 NVARCHAR(250) = LTRIM(RTRIM(@Reason));
        IF @PeriodMonth IS NULL OR DAY(@PeriodMonth) <> 1
            THROW 50400, N'Tháng nhu cầu phải là ngày 1 của tháng', 1;
        IF @EffectiveDate IS NULL OR @EffectiveDate < @PeriodMonth OR @EffectiveDate >= DATEADD(MONTH, 1, @PeriodMonth)
            THROW 50400, N'Ngày áp dụng phải nằm trong tháng được sửa', 1;
        IF @DemandQtyKg IS NOT NULL AND @DemandQtyKg < 0
            THROW 50400, N'Nhu cầu phải là số không âm', 1;
        IF @Reason2 IS NULL OR LEN(@Reason2) = 0
            THROW 50400, N'Lý do là bắt buộc', 1;

        BEGIN TRANSACTION;

        -- Cặp chưa từng có → 404; có nhưng nhà máy, NL hoặc cặp đã ngừng dùng → 400 (AC-LOC-03: NM, NL ngừng hoạt động).
        DECLARE @PairActive BIT = (SELECT fm.IsActive FROM dbo.dim_Factory_Material fm WITH (UPDLOCK, HOLDLOCK)
                                   WHERE fm.FactoryID = @FactoryID AND fm.MaterialID = @MaterialID);
        IF @PairActive IS NULL
            THROW 50404, N'Cặp nhà máy – nguyên liệu không có', 1;
        IF @PairActive = 0
            THROW 50400, N'Nguyên liệu đã ngừng dùng ở nhà máy này', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Factory WHERE FactoryID = @FactoryID AND IsActive = 1)
            THROW 50400, N'Nhà máy đã ngừng dùng', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1)
            THROW 50400, N'Nguyên liệu đã ngừng dùng', 1;

        -- Dòng mới nhất của (cặp, tháng) trước khi thêm: giá trị "cũ" của nhật ký.
        DECLARE @OldID BIGINT, @OldEffective DATE, @OldQty DECIMAL(18,0), @OldReason NVARCHAR(250);
        SELECT TOP (1) @OldID = o.OverrideID, @OldEffective = o.EffectiveDate, @OldQty = o.DemandQtyKg, @OldReason = o.Reason
        FROM dbo.fact_Demand_Override o
        WHERE o.FactoryID = @FactoryID AND o.MaterialID = @MaterialID AND o.PeriodMonth = @PeriodMonth
        ORDER BY o.EffectiveDate DESC, o.OverrideID DESC;

        INSERT INTO dbo.fact_Demand_Override (FactoryID, MaterialID, PeriodMonth, EffectiveDate, DemandQtyKg, Reason, CreatedBy)
        VALUES (@FactoryID, @MaterialID, @PeriodMonth, @EffectiveDate, @DemandQtyKg, @Reason2, @ActorUserID);
        DECLARE @OverrideID BIGINT = SCOPE_IDENTITY();

        DECLARE @OldJson NVARCHAR(MAX) = CASE WHEN @OldID IS NULL THEN N'null' ELSE (
            SELECT CONVERT(NVARCHAR(10), @PeriodMonth, 23) AS periodMonth, CONVERT(NVARCHAR(10), @OldEffective, 23) AS effectiveDate,
                   @OldQty AS demandQtyKg, @OldReason AS reason
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) END;
        DECLARE @NewJson NVARCHAR(MAX) = (
            SELECT CONVERT(NVARCHAR(10), @PeriodMonth, 23) AS periodMonth, CONVERT(NVARCHAR(10), @EffectiveDate, 23) AS effectiveDate,
                   @DemandQtyKg AS demandQtyKg, @Reason2 AS reason
            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}';
        IF LEN(@Detail) > 1000
        BEGIN
            SET @OldJson = CASE WHEN @OldID IS NULL THEN N'null' ELSE (
                SELECT CONVERT(NVARCHAR(10), @PeriodMonth, 23) AS periodMonth, CONVERT(NVARCHAR(10), @OldEffective, 23) AS effectiveDate,
                       @OldQty AS demandQtyKg
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) END;
            SET @NewJson = (
                SELECT CONVERT(NVARCHAR(10), @PeriodMonth, 23) AS periodMonth, CONVERT(NVARCHAR(10), @EffectiveDate, 23) AS effectiveDate,
                       @DemandQtyKg AS demandQtyKg
                FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @Detail = N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}';
        END;
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        DECLARE @Key NVARCHAR(100) = CAST(@OverrideID AS NVARCHAR(100));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'demand-override.create',
            @EntityType = N'fact_Demand_Override', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail2, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @OverrideID AS OverrideID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
