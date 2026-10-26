// Use case: sửa thuộc tính riêng của NL — PIC, số lẻ hiển thị (US-ADM-05, AC-ADM-05.5; BR-31). Quyền material.edit kiểm ở Guard.
// Kiểm bằng domain checkMaterialAttributes (PIC ≤ 100 ký tự, số lẻ 0–3) rồi gọi usp_Material_UpdateAttributes (ghi + nhật ký cùng
// transaction). Không có đường nào sửa mã, tên, Category, Nhóm (AC-02.01): DTO từ chối trường lạ và SP không nhận.
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { checkMaterialAttributes, requireFields, type MaterialAttributes } from '../domain/catalogRules.js';
import { CATALOG_WRITE_REPOSITORY, type CatalogWriteRepository } from '../ports.js';
import { actorOf } from './write-support.js';

export interface UpdateMaterialAttributesInput {
  user: SessionUser;
  ipAddress: string | null;
  materialId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class UpdateMaterialAttributesService {
  constructor(@Inject(CATALOG_WRITE_REPOSITORY) private readonly catalog: CatalogWriteRepository) {}

  async execute(input: UpdateMaterialAttributesInput): Promise<MaterialAttributes & { materialId: number }> {
    const missing = requireFields(input.body, ['displayDecimals']);
    const { value, details } = checkMaterialAttributes(input.body);
    const all = [...missing, ...details.filter((d) => !missing.some((m) => m.field === d.field))];
    if (!value || all.length > 0) throw new ValidationError('Thuộc tính nguyên liệu không hợp lệ', all);

    await this.catalog.updateMaterialAttributes(input.materialId, value, actorOf(input.user, input.ipAddress));
    return { materialId: input.materialId, ...value };
  }
}
