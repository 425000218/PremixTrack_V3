// Use case: sửa lead time NCC (US-ADM-05, AC-ADM-05.5; BR-31). Quyền supplier.edit kiểm ở Guard. Domain checkLeadTime: số nguyên
// 0–365 hoặc null (chưa có). Gọi usp_Supplier_UpdateLeadTime (ghi + nhật ký cùng transaction). Chỉ sửa lead time, không sửa trường khác.
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { checkLeadTime, requireFields } from '../domain/catalogRules.js';
import { CATALOG_WRITE_REPOSITORY, type CatalogWriteRepository } from '../ports.js';
import { actorOf } from './write-support.js';

export interface UpdateSupplierLeadTimeInput {
  user: SessionUser;
  ipAddress: string | null;
  supplierId: number;
  body: Record<string, unknown>;
}

@Injectable()
export class UpdateSupplierLeadTimeService {
  constructor(@Inject(CATALOG_WRITE_REPOSITORY) private readonly catalog: CatalogWriteRepository) {}

  async execute(input: UpdateSupplierLeadTimeInput): Promise<{ supplierId: number; leadTimeDays: number | null }> {
    // Null là "chưa có lead time"; thiếu hẳn trường (kể cả undefined do DTO) là lỗi, để không xóa lead time vì gửi nhầm body rỗng.
    if (input.body.leadTimeDays === undefined) throw new ValidationError('Lead time NCC không hợp lệ', requireFields({}, ['leadTimeDays']));
    const { value, details } = checkLeadTime(input.body.leadTimeDays);
    if (value === undefined) throw new ValidationError('Lead time NCC không hợp lệ', details);

    await this.catalog.updateSupplierLeadTime(input.supplierId, value, actorOf(input.user, input.ipAddress));
    return { supplierId: input.supplierId, leadTimeDays: value };
  }
}
