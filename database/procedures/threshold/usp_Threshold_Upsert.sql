-- ============================================================================
-- usp_Threshold_Upsert — thêm hoặc sửa ngưỡng ghi đè của một cặp (nhà máy, NL) (F02b, US-SUP-09; BR-12, BR-12a, BR-35, BR-36a,
-- AC-SUP-09.1 → .3). Lớp Service đã kiểm bằng domain (thứ tự Critical < Warning < Overstock hiệu lực, dải SafetyDays 0–365,
-- DeliveryDays 1–365, DeliveryQtyKg > 0, phạm vi nhà máy) trong cùng transaction với usp_Config_Get @ForUpdate = 1 (G3); SP không lặp
-- lại thứ tự ngưỡng, các CHECK của cfg_Stock_Threshold (CK_Threshold_*) là lớp an toàn cuối.
-- Cặp phải có trong dim_Factory_Material (không có → 50404). Ghi dòng + nhật ký 'threshold.upsert' trong MỘT transaction, Detail theo
-- BR-53: {"old":null|{…},"new":{…}} (old = null khi thêm mới). UQ_Threshold_Pair được bảo vệ bằng UPDLOCK, HOLDLOCK.
-- Trả MỘT dòng: ThresholdID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Threshold_Upsert
    @FactoryID     INT,
    @MaterialID    INT,
    @WarningDays   DECIMAL(6,1)  = NULL,
    @OverstockDays DECIMAL(6,1)  = NULL,
    @SafetyDays    DECIMAL(6,1)  = NULL,
    @DeliveryDays  DECIMAL(6,1)  = NULL,
    @DeliveryQtyKg DECIMAL(18,0) = NULL,
    @Note          NVARCHAR(250) = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Key NVARCHAR(100) = (SELECT f.FactoryCode + N'/' + m.MaterialCode
                                      FROM dbo.dim_Factory_Material fm
                                      JOIN dbo.dim_Factory f  ON f.FactoryID  = fm.FactoryID
                                      JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID
                                      WHERE fm.FactoryID = @FactoryID AND fm.MaterialID = @MaterialID);
        IF @Key IS NULL
            THROW 50404, N'Cặp nhà máy – nguyên liệu không có trong danh mục', 1;

        DECLARE @Note2 NVARCHAR(250) = NULLIF(LTRIM(RTRIM(@Note)), N'');
        DECLARE @ThresholdID INT, @oW DECIMAL(6,1), @oO DECIMAL(6,1), @oS DECIMAL(6,1), @oD DECIMAL(6,1), @oQ DECIMAL(18,0), @oN NVARCHAR(250);
        SELECT @ThresholdID = t.ThresholdID, @oW = t.WarningDays, @oO = t.OverstockDays, @oS = t.SafetyDays,
               @oD = t.DeliveryDays, @oQ = t.DeliveryQtyKg, @oN = t.Note
        FROM dbo.cfg_Stock_Threshold t WITH (UPDLOCK, HOLDLOCK)
        WHERE t.FactoryID = @FactoryID AND t.MaterialID = @MaterialID;

        DECLARE @OldJson NVARCHAR(MAX) = NULL;
        IF @ThresholdID IS NULL
        BEGIN
            INSERT INTO dbo.cfg_Stock_Threshold (FactoryID, MaterialID, WarningDays, OverstockDays, SafetyDays, DeliveryDays, DeliveryQtyKg, Note, UpdatedBy)
            VALUES (@FactoryID, @MaterialID, @WarningDays, @OverstockDays, @SafetyDays, @DeliveryDays, @DeliveryQtyKg, @Note2, @ActorUserID);
            SET @ThresholdID = SCOPE_IDENTITY();
        END
        ELSE
        BEGIN
            SET @OldJson = (SELECT @oW AS warningDays, @oO AS overstockDays, @oS AS safetyDays, @oD AS deliveryDays, @oQ AS deliveryQtyKg, @oN AS note
                            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            UPDATE dbo.cfg_Stock_Threshold
            SET WarningDays = @WarningDays, OverstockDays = @OverstockDays, SafetyDays = @SafetyDays,
                DeliveryDays = @DeliveryDays, DeliveryQtyKg = @DeliveryQtyKg, Note = @Note2,
                UpdatedBy = @ActorUserID, UpdatedAt = SYSUTCDATETIME()
            WHERE ThresholdID = @ThresholdID;
        END;

        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @WarningDays AS warningDays, @OverstockDays AS overstockDays, @SafetyDays AS safetyDays,
                                                 @DeliveryDays AS deliveryDays, @DeliveryQtyKg AS deliveryQtyKg, @Note2 AS note
                                          FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":' + ISNULL(@OldJson, N'null') + N',"new":' + @NewJson + N'}';
        IF LEN(@Detail) > 1000
        BEGIN
            -- Bỏ ghi chú (chuỗi dài nhất), giữ các con số.
            SET @OldJson = CASE WHEN @OldJson IS NULL THEN NULL
                ELSE (SELECT @oW AS warningDays, @oO AS overstockDays, @oS AS safetyDays, @oD AS deliveryDays, @oQ AS deliveryQtyKg
                      FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES) END;
            SET @NewJson = (SELECT @WarningDays AS warningDays, @OverstockDays AS overstockDays, @SafetyDays AS safetyDays,
                                   @DeliveryDays AS deliveryDays, @DeliveryQtyKg AS deliveryQtyKg
                            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @Detail = N'{"old":' + ISNULL(@OldJson, N'null') + N',"new":' + @NewJson + N'}';
        END;
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'threshold.upsert',
            @EntityType = N'cfg_Stock_Threshold', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail2, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @ThresholdID AS ThresholdID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
