// Lớp 3: sửa thuộc tính NL, lead time NCC, bật/tắt theo dõi cặp qua usp_Material_UpdateAttributes, usp_Supplier_UpdateLeadTime,
// usp_FactoryMaterial_SetTracking (GV-03), tham số khai kiểu. Không quy tắc nghiệp vụ: dữ liệu đến đây đã được Service kiểm bằng domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { MaterialAttributes } from '../domain/catalogRules.js';
import type { CatalogWriteRepository } from '../ports.js';
import { actorParams } from './sql-config.repository.js';

@Injectable()
export class SqlCatalogWriteRepository implements CatalogWriteRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async updateMaterialAttributes(materialId: number, attributes: MaterialAttributes, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_Material_UpdateAttributes', {
      MaterialID: { type: sql.Int, value: materialId },
      Pic: { type: sql.NVarChar(100), value: attributes.pic },
      DisplayDecimals: { type: sql.TinyInt, value: attributes.displayDecimals },
      ...actorParams(actor),
    });
  }

  async updateSupplierLeadTime(supplierId: number, leadTimeDays: number | null, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_Supplier_UpdateLeadTime', {
      SupplierID: { type: sql.Int, value: supplierId },
      LeadTimeDays: { type: sql.SmallInt, value: leadTimeDays },
      ...actorParams(actor),
    });
  }

  async updateSupplierShortName(supplierId: number, shortName: string | null, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_Supplier_UpdateShortName', {
      SupplierID: { type: sql.Int, value: supplierId },
      ShortName: { type: sql.NVarChar(200), value: shortName },
      ...actorParams(actor),
    });
  }

  async setTracking(factoryId: number, materialId: number, isTracked: boolean, confirmDeactivate: boolean, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_FactoryMaterial_SetTracking', {
      FactoryID: { type: sql.Int, value: factoryId },
      MaterialID: { type: sql.Int, value: materialId },
      IsTracked: { type: sql.Bit, value: isTracked },
      ConfirmDeactivate: { type: sql.Bit, value: confirmDeactivate },
      ...actorParams(actor),
    });
  }
}
