-- ============================================================================
-- Migration 009 — Đề nghị điều chuyển giữa các nhà máy (F09; BR-60 → BR-66; US-SUP-13; TASK-TR) cho DB ĐÃ TẠO.
--   1) Bảng dbo.fact_Transfer_Request (đủ 6 loại ràng buộc: PK, UNIQUE mã, 4 FK, 5 CHECK, 2 DEFAULT, NOT NULL) + 2 chỉ mục tổng SENT theo cặp
--      + chỉ mục UNIQUE có lọc UX_TrReq_MatchedTO (một số TO chỉ gắn một đề nghị MATCHED, BR-65).
--   2) Cột dbo.cfg_System.TransferLeadDays TINYINT NOT NULL DEFAULT 2, CHECK 0 → 30 (BR-64). Dòng cấu hình hiện có nhận giá trị 2.
--   3) 4 mã quyền transfer-request.view | .create | .status | .export (BR-66): ma trận 67 → 77 dòng.
--        ADMIN   : đủ 4                              → 31 + 4 = 35
--        PLANNER : đủ 4                              → 20 + 4 = 24
--        FACTORY : transfer-request.view             → 10 + 1 = 11
--        VIEWER  : transfer-request.view             →  6 + 1 =  7
-- Giống phần "6.7" và cột TransferLeadDays của database/schema/PremixTrack_V3_Schema.sql (DB mới dựng từ schema đã có đủ);
-- seed 02_sys_Role.sql đã có sẵn 10 dòng quyền mới cho DB mới.
-- Chạy lại được: kiểm tồn tại trước khi tạo bảng, cột, chỉ mục; chỉ THÊM dòng quyền chưa có (không xóa, không đè vai trò tự tạo).
-- Chạy SAU migration 001 → 008. Trước khi chạy: SAO LƯU DB (BACKUP DATABASE PremixTrack_V3 ...) — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001 -b (G1). Sau đó chạy lại SP usp_Config_Get, usp_Config_Update, usp_Position_LoadSnapshot
-- và 6 SP database/procedures/transfer-request/ (SP cũ đọc cfg_System theo tên cột nên vẫn chạy được trước khi cập nhật).
--
-- Hoàn tác (chỉ khi bảng còn rỗng, đảo ngược thứ tự; chạy trong một transaction):
--   DELETE FROM sys_Role_Permission WHERE PermissionCode IN (N'transfer-request.view', N'transfer-request.create', N'transfer-request.status', N'transfer-request.export');
--   ALTER TABLE dbo.cfg_System DROP CONSTRAINT CK_cfg_TransferLead;
--   ALTER TABLE dbo.cfg_System DROP CONSTRAINT DF_cfg_TransferLead;
--   ALTER TABLE dbo.cfg_System DROP COLUMN TransferLeadDays;
--   DROP TABLE dbo.fact_Transfer_Request;      -- cùng với chỉ mục của bảng; chỉ khi chưa có dòng nào
--   (kèm hoàn lại 3 SP đã sửa về bản trước ở git: usp_Config_Get, usp_Config_Update, usp_Position_LoadSnapshot)
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;   -- bắt buộc cho chỉ mục duy nhất có điều kiện (UX_TrReq_MatchedTO)
SET ANSI_NULLS ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    -- 1) Bảng đề nghị điều chuyển.
    IF OBJECT_ID(N'dbo.fact_Transfer_Request', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.fact_Transfer_Request (
            TransferRequestID      INT IDENTITY(1,1) NOT NULL,
            RequestCode            NVARCHAR(30)  NOT NULL,
            RequestDate            DATE          NOT NULL,
            FromFactoryID          INT           NOT NULL,
            ToFactoryID            INT           NOT NULL,
            MaterialID             INT           NOT NULL,
            RequestedQtyKg         DECIMAL(18,0) NOT NULL,
            NeedByDate             DATE          NOT NULL,
            RequestStatus          NVARCHAR(10)  NOT NULL CONSTRAINT DF_TrReq_Status DEFAULT N'SENT',
            MatchedTransferNumber  NVARCHAR(30)  NULL,
            CreatedBy              INT           NOT NULL,
            CreatedAt              DATETIME2(0)  NOT NULL CONSTRAINT DF_TrReq_Created DEFAULT SYSUTCDATETIME(),
            CONSTRAINT PK_fact_Transfer_Request PRIMARY KEY (TransferRequestID),
            CONSTRAINT UQ_TrReq_Code      UNIQUE (RequestCode),
            CONSTRAINT FK_TrReq_From      FOREIGN KEY (FromFactoryID) REFERENCES dbo.dim_Factory(FactoryID),
            CONSTRAINT FK_TrReq_To        FOREIGN KEY (ToFactoryID)   REFERENCES dbo.dim_Factory(FactoryID),
            CONSTRAINT FK_TrReq_Material  FOREIGN KEY (MaterialID)    REFERENCES dbo.dim_Material(MaterialID),
            CONSTRAINT FK_TrReq_User      FOREIGN KEY (CreatedBy)     REFERENCES dbo.sys_User(UserID),
            CONSTRAINT CK_TrReq_Qty       CHECK (RequestedQtyKg > 0),
            CONSTRAINT CK_TrReq_Status    CHECK (RequestStatus IN (N'SENT', N'MATCHED', N'EXPIRED', N'CANCELLED')),
            CONSTRAINT CK_TrReq_Factories CHECK (FromFactoryID <> ToFactoryID),
            CONSTRAINT CK_TrReq_Matched   CHECK (RequestStatus <> N'MATCHED' OR MatchedTransferNumber IS NOT NULL),
            CONSTRAINT CK_TrReq_NeedBy    CHECK (NeedByDate >= RequestDate)
        );
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TrReq_To' AND object_id = OBJECT_ID(N'dbo.fact_Transfer_Request'))
        CREATE NONCLUSTERED INDEX IX_TrReq_To ON dbo.fact_Transfer_Request (ToFactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_TrReq_From' AND object_id = OBJECT_ID(N'dbo.fact_Transfer_Request'))
        CREATE NONCLUSTERED INDEX IX_TrReq_From ON dbo.fact_Transfer_Request (FromFactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg);

    -- Một số TO chỉ gắn một đề nghị MATCHED (BR-65). EXEC để câu CREATE chỉ biên dịch khi chưa có chỉ mục.
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_TrReq_MatchedTO' AND object_id = OBJECT_ID(N'dbo.fact_Transfer_Request'))
        EXEC (N'CREATE UNIQUE NONCLUSTERED INDEX UX_TrReq_MatchedTO ON dbo.fact_Transfer_Request (MatchedTransferNumber) WHERE RequestStatus = N''MATCHED''');

    -- 2) Cột cấu hình. Cột, DEFAULT và CHECK khai trong MỘT câu ALTER (CHECK không nhìn thấy cột vừa thêm ở câu khác cùng lô).
    IF COL_LENGTH(N'dbo.cfg_System', N'TransferLeadDays') IS NULL
        EXEC (N'ALTER TABLE dbo.cfg_System ADD TransferLeadDays TINYINT NOT NULL
                    CONSTRAINT DF_cfg_TransferLead DEFAULT 2
                    CONSTRAINT CK_cfg_TransferLead CHECK (TransferLeadDays BETWEEN 0 AND 30)');

    -- 3) Mã quyền (chỉ thêm dòng chưa có).
    INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
    SELECT v.RoleCode, v.PermissionCode
    FROM (VALUES
        (N'ADMIN',   N'transfer-request.view'),
        (N'ADMIN',   N'transfer-request.create'),
        (N'ADMIN',   N'transfer-request.status'),
        (N'ADMIN',   N'transfer-request.export'),
        (N'PLANNER', N'transfer-request.view'),
        (N'PLANNER', N'transfer-request.create'),
        (N'PLANNER', N'transfer-request.status'),
        (N'PLANNER', N'transfer-request.export'),
        (N'FACTORY', N'transfer-request.view'),
        (N'VIEWER',  N'transfer-request.view')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 009: bảng fact_Transfer_Request, cột cfg_System.TransferLeadDays, 4 mã quyền transfer-request.* đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
