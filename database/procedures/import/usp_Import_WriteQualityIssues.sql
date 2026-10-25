-- ============================================================================
-- usp_Import_WriteQualityIssues — ghi cảnh báo chất lượng của một lần nạp (sys_Data_Quality_Issue; F03b, BR-15d, BR-21a).
-- Cảnh báo KHÔNG chặn nạp. Mức (Severity) do Service quyết (Q-004 chưa chốt: mọi cảnh báo là WARNING như bản FE).
-- Trả số dòng đã ghi: InsertedRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_WriteQualityIssues
    @BatchID INT,
    @Issues  dbo.ImportQualityIssueList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID)
            THROW 50404, N'Không tìm thấy lần nạp để ghi cảnh báo', 1;

        INSERT INTO dbo.sys_Data_Quality_Issue (BatchID, RuleCode, Severity, FactoryID, MaterialID, Detail)
        SELECT @BatchID, i.RuleCode, i.Severity, i.FactoryID, i.MaterialID, i.Detail
          FROM @Issues i;

        SELECT @@ROWCOUNT AS InsertedRows;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
