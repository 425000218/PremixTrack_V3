// Use case: danh sách vai trò (đặc tả 5.1 "Danh sách vai trò", GV-08). Màn hình Tài khoản lấy tất cả cho ô chọn vai trò
// (plan TASK-B02 D2: quyền role.view hoặc user.view, kiểm ở Guard); màn hình Phân quyền (F01c) lọc phạm vi, tìm,
// sắp xếp, phân trang Tất cả / 50 / 20 / 10.
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import type { FactoryScope } from '../domain/AuthUser.js';
import { ROLE_REPOSITORY, type RoleRepository, type RoleSortColumn, type RoleSummary } from '../ports.js';

export interface ListRolesInput {
  page: PageRequest;
  factoryScope?: FactoryScope;
}

export interface ListRolesResult {
  items: RoleSummary[];
  meta: PageMeta;
}

@Injectable()
export class ListRolesService {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  async execute(input: ListRolesInput): Promise<ListRolesResult> {
    const { page } = input;
    const { items, totalItems } = await this.roles.page({
      search: page.search,
      factoryScope: input.factoryScope,
      // Controller đã giới hạn sort theo ROLE_SORT_COLUMNS.
      sort: (page.sort as RoleSortColumn | undefined) ?? 'roleCode',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
