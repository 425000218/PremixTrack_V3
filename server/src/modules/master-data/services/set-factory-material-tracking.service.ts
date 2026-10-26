// Use case: bật/tắt theo dõi cặp (nhà máy, NL) (US-SUP-02; BR-31, BR-52, AC-SUP-02.1 → .3). Quyền factory-material.edit kiểm ở Guard
// (PLANNER; ADMIN, FACTORY, VIEWER → 403); phạm vi nhà máy kiểm ở đây (G5). Tắt cặp còn PO Pending mà thiếu confirmDeactivate = true:
// usp_FactoryMaterial_SetTracking ném 50409 → 409, KHÔNG ghi gì (kể cả nhật ký) — quyết định nằm trong SP để kiểm và ghi cùng một
// transaction. Giao diện gửi lần đầu không kèm xác nhận, nhận 409 rồi hỏi người dùng lần hai và gửi lại với confirmDeactivate = true.
import { Inject, Injectable } from '@nestjs/common';
import type { SessionUser } from '../../auth/ports.js';
import { CATALOG_WRITE_REPOSITORY, type CatalogWriteRepository } from '../ports.js';
import { actorOf, assertFactoryInScope } from './write-support.js';

export interface SetTrackingInput {
  user: SessionUser;
  ipAddress: string | null;
  factoryId: number;
  materialId: number;
  isTracked: boolean;
  confirmDeactivate?: boolean;
}

@Injectable()
export class SetFactoryMaterialTrackingService {
  constructor(@Inject(CATALOG_WRITE_REPOSITORY) private readonly catalog: CatalogWriteRepository) {}

  async execute(input: SetTrackingInput): Promise<{ factoryId: number; materialId: number; isTracked: boolean }> {
    assertFactoryInScope(input.user, input.factoryId);
    await this.catalog.setTracking(
      input.factoryId,
      input.materialId,
      input.isTracked,
      input.confirmDeactivate === true,
      actorOf(input.user, input.ipAddress),
    );
    return { factoryId: input.factoryId, materialId: input.materialId, isTracked: input.isTracked };
  }
}
