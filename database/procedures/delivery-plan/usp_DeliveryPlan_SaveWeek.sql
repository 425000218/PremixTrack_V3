-- ============================================================================
-- usp_DeliveryPlan_SaveWeek — lưu thay đổi của lưới kế hoạch giao một tuần + nhật ký trong MỘT transaction (F07, US-SUP-06, US-LOC-01; BR-26 → BR-26d, BR-53).
-- Nhận TVP @Changes (thêm 'I', sửa lượng / ghi chú 'U', xóa 'D' từng dòng ngày) do Service tính bằng domain planChanges; SP chỉ áp dụng.
-- Chống ghi đè lưới (Q-003 b, chủ dự án chốt 27/10/2026): trong transaction, khóa (UPDLOCK, HOLDLOCK) mọi dòng trong phạm vi lưu
-- (tuần @WeekStart → +6 ngày, @FactoryID, @MaterialID, @OnlyUserID — cùng phạm vi với tập 1 của usp_DeliveryPlan_GetWeek) rồi so MAX(UpdatedAt)
-- với @LastUpdatedAt người dùng đã tải; lệch → THROW 50409 TRƯỚC KHI ghi bất cứ thứ gì (không dòng nào được ghi). Phạm vi chưa có dòng → NULL;
-- NULL khớp NULL. Giới hạn đã biết: UpdatedAt là DATETIME2(0) (độ phân giải 1 giây), và người khác chỉ XÓA một dòng không phải dòng mới nhất thì
-- MAX(UpdatedAt) không đổi nên không bị phát hiện.
-- Một thay đổi sai → 50400 nêu "thay đổi Seq" (Service đã kiểm bằng domain parseSaveBody, đây là lớp an toàn): Op lạ, kg <= 0, ngày ngoài tuần,
-- NM / NL ngoài phạm vi lưu, cặp NM – NL không có trong danh mục, NCC không có, PO không thuộc (NM, NL, NCC) ở PO Pending. PlanID của 'U', 'D' không
-- còn trong phạm vi (người khác vừa xóa) → 50409. FACTORY (@OnlyUserID) đụng nhà máy không được gán → 50403 (mặc định từ chối, G5). Trùng khóa
-- UX_Plan_Key (2601, 2627) đổi thành 50409.
-- Nhật ký 'delivery-plan.save' (chỉ khi có thay đổi) theo BR-53 dạng TÓM TẮT vì Detail <= 1000 ký tự:
-- {"changedCells":n,"oldTotalKg":x,"newTotalKg":y} (tổng kg của phạm vi lưu trước và sau). Người tạo dòng ở CreatedBy; người sửa cuối ở nhật ký.
-- Trả hai tập: 1) LastUpdatedAt mới (mốc cho lần lưu kế tiếp), ChangedCells;
--   2) tổng theo từng PO có dòng trong phạm vi lưu: FactoryID, FactoryCode, MaterialID, MaterialCode, PONumber, SnapshotDate (ngày chốt PO Pending mới nhất),
--      PlannedAfterKg (tổng kế hoạch của PO từ SAU ngày đó, mọi tuần), RemainingKg (còn lại ở bản đó) — domain overRemaining so sánh để cảnh báo BR-26d;
--      chưa nạp PO Pending lần nào → tập rỗng. SP không so sánh, không đổi đơn vị (G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DeliveryPlan_SaveWeek
    @WeekStart     DATE,
    @FactoryID     INT = NULL,
    @MaterialID    INT = NULL,
    @OnlyUserID    INT = NULL,
    @LastUpdatedAt DATETIME2(0) = NULL,
    @Changes       dbo.DeliveryPlanChangeList READONLY,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @WeekStart IS NULL
            THROW 50400, N'Thiếu tuần cần lưu', 1;
        DECLARE @WeekEnd DATE = DATEADD(DAY, 6, @WeekStart);
        DECLARE @Bad INT, @Msg NVARCHAR(300);

        BEGIN TRANSACTION;

        -- Khóa và đọc phạm vi lưu một lần: mốc ghi đè, tổng cũ, danh sách PlanID hợp lệ cho 'U', 'D'.
        SELECT p.PlanID, p.UpdatedAt, p.PlannedQtyKg
        INTO #Scope
        FROM dbo.fact_Delivery_Plan p WITH (UPDLOCK, HOLDLOCK)
        WHERE p.PlanDate BETWEEN @WeekStart AND @WeekEnd
          AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID));

        DECLARE @Current DATETIME2(0) = (SELECT MAX(UpdatedAt) FROM #Scope);
        DECLARE @OldTotal DECIMAL(18,0) = (SELECT ISNULL(SUM(PlannedQtyKg), 0) FROM #Scope);
        IF ISNULL(@Current, '0001-01-01') <> ISNULL(@LastUpdatedAt, '0001-01-01')
            THROW 50409, N'Lưới đã được người khác lưu, tải lại', 1;

        -- Kiểm từng thay đổi (lớp an toàn; Service đã kiểm bằng domain).
        SELECT TOP (1) @Bad = Seq FROM @Changes WHERE Op NOT IN ('I', 'U', 'D') ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': loại thay đổi không hợp lệ';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = Seq FROM @Changes
        WHERE (Op = 'I' AND (PlanDate IS NULL OR FactoryID IS NULL OR MaterialID IS NULL OR SupplierID IS NULL OR PlannedQtyKg IS NULL))
           OR (Op = 'U' AND (PlanID IS NULL OR PlannedQtyKg IS NULL))
           OR (Op = 'D' AND PlanID IS NULL)
        ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': thiếu dữ liệu bắt buộc';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = Seq FROM @Changes WHERE Op IN ('I', 'U') AND PlannedQtyKg <= 0 ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': số kg phải lớn hơn 0';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = Seq FROM @Changes WHERE Op = 'I' AND PlanDate NOT BETWEEN @WeekStart AND @WeekEnd ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': ngày nằm ngoài tuần đang lưu';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = Seq FROM @Changes
        WHERE Op = 'I' AND ((@FactoryID IS NOT NULL AND FactoryID <> @FactoryID) OR (@MaterialID IS NOT NULL AND MaterialID <> @MaterialID))
        ORDER BY Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': nằm ngoài nhà máy hoặc nguyên liệu đang lọc';
            THROW 50400, @Msg, 1;
        END;

        -- Phạm vi nhà máy của FACTORY: thêm dòng vào nhà máy không được gán → 403.
        IF @OnlyUserID IS NOT NULL AND EXISTS (
            SELECT 1 FROM @Changes c
            WHERE c.Op = 'I' AND NOT EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = c.FactoryID))
            THROW 50403, N'Không đủ quyền với nhà máy này', 1;

        SELECT TOP (1) @Bad = c.Seq FROM @Changes c
        WHERE c.Op = 'I' AND NOT EXISTS (SELECT 1 FROM dbo.dim_Factory_Material fm WHERE fm.FactoryID = c.FactoryID AND fm.MaterialID = c.MaterialID)
        ORDER BY c.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': cặp nhà máy – nguyên liệu không có trong danh mục';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = c.Seq FROM @Changes c
        WHERE c.Op = 'I' AND NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierID = c.SupplierID)
        ORDER BY c.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': không có nhà cung cấp này';
            THROW 50400, @Msg, 1;
        END;

        SELECT TOP (1) @Bad = c.Seq FROM @Changes c
        WHERE c.Op = 'I' AND c.PONumber IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM dbo.fact_PO_Pending pp
                          WHERE pp.FactoryID = c.FactoryID AND pp.MaterialID = c.MaterialID AND pp.SupplierID = c.SupplierID AND pp.PONumber = c.PONumber)
        ORDER BY c.Seq;
        IF @Bad IS NOT NULL
        BEGIN
            SET @Msg = N'Thay đổi ' + CAST(@Bad AS NVARCHAR(10)) + N': PO không thuộc nhà máy, nguyên liệu, nhà cung cấp này';
            THROW 50400, @Msg, 1;
        END;

        -- Dòng cần sửa, xóa phải còn trong phạm vi (người khác vừa xóa hoặc dòng thuộc phạm vi khác → lưới đã đổi).
        IF EXISTS (SELECT 1 FROM @Changes c WHERE c.Op IN ('U', 'D') AND NOT EXISTS (SELECT 1 FROM #Scope s WHERE s.PlanID = c.PlanID))
            THROW 50409, N'Lưới đã được người khác lưu, tải lại', 1;

        -- Ghi: xóa, sửa, thêm. Dòng thêm mang người lưu ở CreatedBy; UpdatedAt kỹ thuật (UTC) là mốc chống ghi đè.
        DELETE p FROM dbo.fact_Delivery_Plan p JOIN @Changes c ON c.Op = 'D' AND c.PlanID = p.PlanID;

        UPDATE p SET PlannedQtyKg = c.PlannedQtyKg, Note = c.Note, UpdatedAt = SYSUTCDATETIME()
        FROM dbo.fact_Delivery_Plan p JOIN @Changes c ON c.Op = 'U' AND c.PlanID = p.PlanID;

        INSERT INTO dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PONumber, PlannedQtyKg, Note, CreatedBy)
        SELECT c.PlanDate, c.FactoryID, c.MaterialID, c.SupplierID, c.PONumber, c.PlannedQtyKg, c.Note, @ActorUserID
        FROM @Changes c WHERE c.Op = 'I' ORDER BY c.Seq;

        DECLARE @Changed INT = (SELECT COUNT(*) FROM @Changes);
        DECLARE @NewTotal DECIMAL(18,0) = (
            SELECT ISNULL(SUM(p.PlannedQtyKg), 0) FROM dbo.fact_Delivery_Plan p
            WHERE p.PlanDate BETWEEN @WeekStart AND @WeekEnd
              AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
              AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
              AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID)));
        DECLARE @NewLast DATETIME2(0) = (
            SELECT MAX(p.UpdatedAt) FROM dbo.fact_Delivery_Plan p
            WHERE p.PlanDate BETWEEN @WeekStart AND @WeekEnd
              AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
              AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
              AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID)));

        IF @Changed > 0
        BEGIN
            DECLARE @Detail NVARCHAR(1000) = CAST(
                N'{"changedCells":' + CAST(@Changed AS NVARCHAR(10)) + N',"oldTotalKg":' + CAST(@OldTotal AS NVARCHAR(30))
                + N',"newTotalKg":' + CAST(@NewTotal AS NVARCHAR(30)) + N'}' AS NVARCHAR(1000));
            DECLARE @Key NVARCHAR(100) = CONVERT(NVARCHAR(10), @WeekStart, 23) + N'|' + ISNULL(CAST(@FactoryID AS NVARCHAR(10)), N'*')
                + N'|' + ISNULL(CAST(@MaterialID AS NVARCHAR(10)), N'*');
            EXEC dbo.usp_Audit_Write
                @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'delivery-plan.save',
                @EntityType = N'fact_Delivery_Plan', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;
        END;

        -- Tổng theo PO của các dòng trong phạm vi lưu (dữ liệu thô cho cảnh báo BR-26d ở domain overRemaining).
        DECLARE @Cutoff DATE = (SELECT MAX(SnapshotDate) FROM dbo.fact_PO_Pending);
        SELECT x.FactoryID, f.FactoryCode, x.MaterialID, m.MaterialCode, x.PONumber, CONVERT(NVARCHAR(10), @Cutoff, 23) AS SnapshotDate,
               (SELECT ISNULL(SUM(p.PlannedQtyKg), 0) FROM dbo.fact_Delivery_Plan p
                WHERE p.FactoryID = x.FactoryID AND p.MaterialID = x.MaterialID AND p.PONumber = x.PONumber AND p.PlanDate > @Cutoff) AS PlannedAfterKg,
               (SELECT ISNULL(SUM(pp.RemainingQtyKg), 0) FROM dbo.fact_PO_Pending pp
                WHERE pp.SnapshotDate = @Cutoff AND pp.FactoryID = x.FactoryID AND pp.MaterialID = x.MaterialID AND pp.PONumber = x.PONumber) AS RemainingKg
        INTO #PoTotals
        FROM (SELECT DISTINCT p.FactoryID, p.MaterialID, p.PONumber FROM dbo.fact_Delivery_Plan p
              WHERE p.PONumber IS NOT NULL AND p.PlanDate BETWEEN @WeekStart AND @WeekEnd
                AND (@FactoryID IS NULL OR p.FactoryID = @FactoryID)
                AND (@MaterialID IS NULL OR p.MaterialID = @MaterialID)
                AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = p.FactoryID))) x
        JOIN dbo.dim_Factory f ON f.FactoryID = x.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = x.MaterialID
        WHERE @Cutoff IS NOT NULL;

        COMMIT TRANSACTION;
        SELECT @NewLast AS LastUpdatedAt, @Changed AS ChangedCells;
        SELECT FactoryID, FactoryCode, MaterialID, MaterialCode, PONumber, SnapshotDate, PlannedAfterKg, RemainingKg
        FROM #PoTotals ORDER BY FactoryCode, MaterialCode, PONumber;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        IF ERROR_NUMBER() IN (2601, 2627)
            THROW 50409, N'Trùng khóa kế hoạch (cùng ngày, nhà máy, nguyên liệu, nhà cung cấp, PO), tải lại lưới', 1;
        THROW;
    END CATCH
END;
GO
