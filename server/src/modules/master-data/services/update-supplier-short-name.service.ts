// Use case: sửa tên viết tắt NCC (Q-130, AC-ADM-05.6). Quyền supplier.edit kiểm ở Guard. Domain checkShortName: chuỗi ≤ 30 ký tự sau khi
// cắt khoảng trắng; rỗng hoặc null = xóa. Gọi usp_Supplier_UpdateShortName (ghi + nhật ký cùng transaction; trùng NCC khác → 409).
// Chỉ sửa tên viết tắt, không sửa trường khác.
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { checkShortName, requireFields } from '../domain/catalogRules.js';
import { CATALOG_WRITE_REPOSITORY, type CatalogWriteRepository } from '../ports.js';
import { actorOf } from './write-support.js';

export interface UpdateSupplierShortNameInput {
  user: SessionUser;
  ipAddress: string | null;
  supplierId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class UpdateSupplierShortNameService {
  constructor(@Inject(CATALOG_WRITE_REPOSITORY) private readonly catalog: CatalogWriteRepository) {}

  async execute(input: UpdateSupplierShortNameInput): Promise<{ supplierId: number; shortName: string | null }> {
    // Null là "xóa tên viết tắt"; thiếu hẳn trường là lỗi, để không xóa vì gửi nhầm body rỗng.
    if (input.body.shortName === undefined) throw new ValidationError('Tên viết tắt NCC không hợp lệ', requireFields({}, ['shortName']));
    const { value, details } = checkShortName(input.body.shortName);
    if (value === undefined) throw new ValidationError('Tên viết tắt NCC không hợp lệ', details);

    await this.catalog.updateSupplierShortName(input.supplierId, value, actorOf(input.user, input.ipAddress));
    return { supplierId: input.supplierId, shortName: value };
  }
}
