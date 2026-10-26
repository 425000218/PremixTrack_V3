-- ============================================================================
-- usp_FactoryMaterial_SetTracking — bật/tắt theo dõi cặp (nhà máy, NL) (F02b, US-SUP-02; BR-31, BR-52, AC-SUP-02.1 → .3).
-- Chỉ đổi IsTracked; không đổi dữ liệu đã nạp và không tạo cặp (cặp lấy từ Master, BR-31). Phạm vi nhà máy do lớp Service kiểm (G5).
-- BR-52, xác nhận hai bước: tắt (1 → 0) mà tổng RemainingQtyKg PO Pending của cặp ở bản PO Pending MỚI NHẤT (SnapshotDate lớn nhất
-- của fact_PO_Pending) > 0 thì chỉ ghi khi @ConfirmDeactivate = 1; thiếu → 50409, KHÔNG ghi gì (kể cả nhật ký). Quyết định này nằm
-- trong SP, cùng transaction với việc ghi, như BR-28a của usp_Block_Create (đặc tả E.2): kiểm rồi ghi không bị xen ngang.
-- Bật lại, hoặc cờ không đổi → không hỏi xác nhận. Không có cặp → 50404.
-- Nhật ký 'factory-material.track' theo BR-53: {"old":{"isTracked":…},"new":{"isTracked":…[,"confirmDeactivate":true,"poPendingKg":n]}};
-- việc xác nhận được ghi trong "new". Trả MỘT dòng: IsTracked sau khi ghi.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_FactoryMaterial_SetTracking
    @FactoryID         INT,
    @MaterialID        INT,
    @IsTracked         BIT,
    @ConfirmDeactivate BIT = 0,
    @ActorUserID       INT,
    @ActorUsername     NVARCHAR(50),
    @IpAddress         NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldTracked BIT, @Found BIT = 0;
        SELECT @OldTracked = fm.IsTracked, @Found = 1
        FROM dbo.dim_Factory_Material fm WITH (UPDLOCK, HOLDLOCK)
        WHERE fm.FactoryID = @FactoryID AND fm.MaterialID = @MaterialID;

        IF @Found = 0
            THROW 50404, N'Cặp nhà máy – nguyên liệu không có trong danh mục', 1;
        IF @IsTracked IS NULL
            THROW 50400, N'isTracked phải là true hoặc false', 1;

        DECLARE @PendingKg DECIMAL(18,0) = 0, @Confirmed BIT = 0;
        IF @IsTracked = 0 AND @OldTracked = 1
        BEGIN
            DECLARE @LatestPo DATE = (SELECT MAX(SnapshotDate) FROM dbo.fact_PO_Pending);
            SELECT @PendingKg = ISNULL(SUM(p.RemainingQtyKg), 0)
            FROM dbo.fact_PO_Pending p
            WHERE p.SnapshotDate = @LatestPo AND p.FactoryID = @FactoryID AND p.MaterialID = @MaterialID;

            IF @PendingKg > 0
            BEGIN
                IF ISNULL(@ConfirmDeactivate, 0) = 0
                BEGIN
                    DECLARE @Msg NVARCHAR(300) = N'Cặp này vẫn còn đơn mua hàng đang chờ nhận (còn '
                        + CONVERT(NVARCHAR(30), CAST(@PendingKg AS BIGINT)) + N' kg); gửi confirmDeactivate = true để xác nhận tắt theo dõi';
                    THROW 50409, @Msg, 1;
                END;
                SET @Confirmed = 1;
            END;
        END;

        IF @OldTracked <> @IsTracked
            UPDATE dbo.dim_Factory_Material SET IsTracked = @IsTracked WHERE FactoryID = @FactoryID AND MaterialID = @MaterialID;

        DECLARE @Key NVARCHAR(100) = (SELECT f.FactoryCode + N'/' + m.MaterialCode
                                      FROM dbo.dim_Factory f, dbo.dim_Material m
                                      WHERE f.FactoryID = @FactoryID AND m.MaterialID = @MaterialID);
        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @OldTracked AS isTracked FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        DECLARE @NewJson NVARCHAR(MAX) = CASE WHEN @Confirmed = 1
            THEN (SELECT @IsTracked AS isTracked, CAST(1 AS BIT) AS confirmDeactivate, @PendingKg AS poPendingKg FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)
            ELSE (SELECT @IsTracked AS isTracked FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END;
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'factory-material.track',
            @EntityType = N'dim_Factory_Material', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @IsTracked AS IsTracked;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
