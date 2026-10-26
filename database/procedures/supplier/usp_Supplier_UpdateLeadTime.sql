-- ============================================================================
-- usp_Supplier_UpdateLeadTime — sửa lead time NCC (F02b, BR-31, AC-ADM-05.5). Chỉ cột LeadTimeDays; NULL = chưa có (không thay
-- bằng mặc định ở đây, G3). Nạp lại Master không đụng cột này. Ghi dòng + nhật ký 'supplier.update' trong MỘT transaction,
-- Detail theo BR-53: {"old":{"leadTimeDays":…},"new":{…}}. Không có NCC → 50404; ngoài 0–365 → 50400 (lớp an toàn, CK_dim_Supplier_Lead).
-- Trả MỘT dòng: SupplierID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Supplier_UpdateLeadTime
    @SupplierID    INT,
    @LeadTimeDays  SMALLINT = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @OldLead SMALLINT, @Code NVARCHAR(20), @Found BIT = 0;
        SELECT @OldLead = s.LeadTimeDays, @Code = s.SupplierCode, @Found = 1
        FROM dbo.dim_Supplier s WITH (UPDLOCK, HOLDLOCK)
        WHERE s.SupplierID = @SupplierID;

        IF @Found = 0
            THROW 50404, N'Không có nhà cung cấp này', 1;
        IF @LeadTimeDays IS NOT NULL AND (@LeadTimeDays < 0 OR @LeadTimeDays > 365)
            THROW 50400, N'Lead time phải từ 0 đến 365 ngày', 1;

        UPDATE dbo.dim_Supplier SET LeadTimeDays = @LeadTimeDays WHERE SupplierID = @SupplierID;

        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @OldLead AS leadTimeDays FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @LeadTimeDays AS leadTimeDays FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @Detail NVARCHAR(1000) = CAST(N'{"old":' + @OldJson + N',"new":' + @NewJson + N'}' AS NVARCHAR(1000));
        EXEC dbo.usp_Audit_Write
            @UserID = @ActorUserID, @Username = @ActorUsername, @Action = N'supplier.update',
            @EntityType = N'dim_Supplier', @EntityKey = @Code, @Result = N'SUCCESS', @Detail = @Detail, @IpAddress = @IpAddress;

        COMMIT TRANSACTION;
        SELECT @SupplierID AS SupplierID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
