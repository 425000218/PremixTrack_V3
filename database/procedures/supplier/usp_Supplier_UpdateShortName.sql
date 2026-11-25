-- ============================================================================
-- usp_Supplier_UpdateShortName — sửa tên viết tắt NCC (Q-130, AC-ADM-05.6). Chỉ cột ShortName; cắt khoảng trắng hai đầu, chuỗi rỗng
-- hoặc NULL → lưu NULL (xóa tên viết tắt). Nạp lại Master / PO Pending không đụng cột này (như LeadTimeDays).
-- Ghi dòng + nhật ký 'supplier.update' trong MỘT transaction, Detail theo BR-53: {"old":{"shortName":…},"new":{…}}.
-- Không có NCC → 50404; dài quá 30 ký tự → 50400; trùng tên viết tắt của NCC khác (không phân biệt hoa thường) → 50409,
-- bắt trước khi chạm chỉ mục UX_dim_Supplier_ShortName (chỉ mục là lớp an toàn khi hai người lưu cùng lúc).
-- Trả MỘT dòng: SupplierID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Supplier_UpdateShortName
    @SupplierID    INT,
    @ShortName     NVARCHAR(200) = NULL,
    @ActorUserID   INT,
    @ActorUsername NVARCHAR(50),
    @IpAddress     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Old NVARCHAR(30), @Code NVARCHAR(20), @Found BIT = 0;
        SELECT @Old = s.ShortName, @Code = s.SupplierCode, @Found = 1
        FROM dbo.dim_Supplier s WITH (UPDLOCK, HOLDLOCK)
        WHERE s.SupplierID = @SupplierID;

        IF @Found = 0
            THROW 50404, N'Không có nhà cung cấp này', 1;

        DECLARE @New NVARCHAR(200) = NULLIF(LTRIM(RTRIM(@ShortName)), N'');
        IF @New IS NOT NULL AND LEN(@New) > 30
            THROW 50400, N'Tên viết tắt tối đa 30 ký tự', 1;
        IF @New IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.dim_Supplier x WITH (UPDLOCK, HOLDLOCK)
                                        WHERE x.ShortName = @New AND x.SupplierID <> @SupplierID)
            THROW 50409, N'Tên viết tắt đã dùng cho nhà cung cấp khác', 1;

        UPDATE dbo.dim_Supplier SET ShortName = @New WHERE SupplierID = @SupplierID;

        DECLARE @OldJson NVARCHAR(MAX) = (SELECT @Old AS shortName FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        DECLARE @NewJson NVARCHAR(MAX) = (SELECT @New AS shortName FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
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
