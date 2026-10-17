-- ============================================================================
-- usp_User_Delete — xóa tài khoản CHƯA có dữ liệu (D3, đặc tả 3.3, 5.1; plan TASK-B02 D1, D9) trong MỘT transaction.
-- "Có dữ liệu" = tài khoản xuất hiện ở bất kỳ bảng nào dưới đây (đếm theo từng loại):
--   lần nạp, cấu hình chung, ngưỡng theo cặp, khóa tồn, mở khóa tồn, kế hoạch giao, đề nghị mua, nhu cầu sửa tay,
--   vai trò (người sửa cuối) và NHẬT KÝ THAO TÁC (chủ dự án chốt 17/10/2026: nhật ký chỉ thêm dòng, không được bỏ UserID).
-- Kết quả: luôn trả MỘT tập (Kind, RowCount).
--   - Có dữ liệu → các loại có số dòng > 0, KHÔNG xóa gì; lớp Service đổi thành 409 kèm chi tiết, gợi ý khóa.
--   - Không có → xóa nhà máy gán, xóa tài khoản, ghi nhật ký user.delete; tập kết quả rỗng.
-- Lớp Service đã kiểm không tự xóa (403) và A7 (403). Tài khoản không có → 50404.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_Delete
    @UserID        INT,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Username NVARCHAR(50);
        SELECT @Username = u.Username FROM dbo.sys_User u WITH (UPDLOCK, HOLDLOCK) WHERE u.UserID = @UserID;
        IF @Username IS NULL
            THROW 50404, N'Không có tài khoản này', 1;

        DECLARE @Usage TABLE (SortOrder INT NOT NULL, Kind NVARCHAR(30) NOT NULL, [RowCount] INT NOT NULL);
        INSERT INTO @Usage (SortOrder, Kind, [RowCount])
        SELECT 1,  N'IMPORT_BATCH',     COUNT(*) FROM dbo.sys_Import_Batch       WHERE ImportedBy = @UserID UNION ALL
        SELECT 2,  N'SYSTEM_CONFIG',    COUNT(*) FROM dbo.cfg_System             WHERE UpdatedBy  = @UserID UNION ALL
        SELECT 3,  N'THRESHOLD',        COUNT(*) FROM dbo.cfg_Stock_Threshold    WHERE UpdatedBy  = @UserID UNION ALL
        SELECT 4,  N'BLOCK_CREATED',    COUNT(*) FROM dbo.fact_Inventory_Block   WHERE CreatedBy  = @UserID UNION ALL
        SELECT 5,  N'BLOCK_RELEASED',   COUNT(*) FROM dbo.fact_Inventory_Block   WHERE ReleasedBy = @UserID UNION ALL
        SELECT 6,  N'DELIVERY_PLAN',    COUNT(*) FROM dbo.fact_Delivery_Plan     WHERE CreatedBy  = @UserID UNION ALL
        SELECT 7,  N'PURCHASE_REQUEST', COUNT(*) FROM dbo.fact_Purchase_Request  WHERE CreatedBy  = @UserID UNION ALL
        SELECT 8,  N'DEMAND_OVERRIDE',  COUNT(*) FROM dbo.fact_Demand_Override   WHERE CreatedBy  = @UserID UNION ALL
        SELECT 9,  N'ROLE',             COUNT(*) FROM dbo.sys_Role               WHERE UpdatedBy  = @UserID UNION ALL
        SELECT 10, N'AUDIT_LOG',        COUNT(*) FROM dbo.sys_Audit_Log          WHERE UserID     = @UserID;

        IF EXISTS (SELECT 1 FROM @Usage WHERE [RowCount] > 0)
        BEGIN
            COMMIT TRANSACTION;
            SELECT Kind, [RowCount] FROM @Usage WHERE [RowCount] > 0 ORDER BY SortOrder;
            RETURN;
        END;

        DELETE FROM dbo.sys_User_Factory WHERE UserID = @UserID;
        DELETE FROM dbo.sys_User WHERE UserID = @UserID;

        DECLARE @Key NVARCHAR(100) = CAST(@UserID AS NVARCHAR(100));
        DECLARE @Detail NVARCHAR(1000) = N'Xóa tài khoản ' + @Username;
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'user.delete',
            @EntityType = N'sys_User', @EntityKey = @Key, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;

        SELECT Kind, [RowCount] FROM @Usage WHERE 1 = 0;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
