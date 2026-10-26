-- ============================================================================
-- usp_Threshold_Delete — xóa ngưỡng ghi đè của một cặp (F02b, US-SUP-09; BR-12, AC-SUP-09.1 "xóa ghi đè → về mặc định").
-- Xóa dòng cfg_Stock_Threshold (gồm cả số ngày an toàn, N riêng, định mức một chuyến của dòng đó); vị thế dùng lại cfg_System. Cặp
-- vẫn được theo dõi. Phạm vi nhà máy do lớp Service kiểm (G5). Ghi nhật ký 'threshold.delete' cùng transaction, Detail theo BR-53:
-- {"old":{…},"new":null}. Không có dòng ghi đè → 50404. Trả MỘT dòng: ThresholdID đã xóa.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Threshold_Delete
    @FactoryID     INT,
    @MaterialID    INT,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @ThresholdID INT, @oW DECIMAL(6,1), @oO DECIMAL(6,1), @oS DECIMAL(6,1), @oD DECIMAL(6,1), @oQ DECIMAL(18,0), @oN NVARCHAR(250);
        SELECT @ThresholdID = t.ThresholdID, @oW = t.WarningDays, @oO = t.OverstockDays, @oS = t.SafetyDays,
               @oD = t.DeliveryDays, @oQ = t.DeliveryQtyKg, @oN = t.Note
        FROM dbo.cfg_Stock_Threshold t WITH (UPDLOCK, HOLDLOCK)
        WHERE t.FactoryID = @FactoryID AND t.MaterialID = @MaterialID;

        IF @ThresholdID IS NULL
            THROW 50404, N'Cặp này chưa có ngưỡng ghi đè', 1;

        DECLARE @Key NVARCHAR(100) = (SELECT f.FactoryCode + N'/' + m.MaterialCode
                                      FROM dbo.dim_Factory f, dbo.dim_Material m
                                      WHERE f.FactoryID = @FactoryID AND m.MaterialID = @MaterialID);
        DELETE FROM dbo.cfg_Stock_Threshold WHERE ThresholdID = @ThresholdID;

        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @oW AS warningDays, @oO AS overstockDays, @oS AS safetyDays, @oD AS deliveryDays,
                                                 @oQ AS deliveryQtyKg, @oN AS note
                                          FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(MAX) = N'{"old":' + @OldJson + N',"new":null}';
        IF LEN(@Detail) > 1000
        BEGIN
            SET @OldJson = (SELECT @oW AS warningDays, @oO AS overstockDays, @oS AS safetyDays, @oD AS deliveryDays, @oQ AS deliveryQtyKg
                            FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
            SET @Detail = N'{"old":' + @OldJson + N',"new":null}';
        END;
        DECLARE @Detail2 NVARCHAR(1000) = CAST(@Detail AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'threshold.delete',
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
