// Use case: danh sách tài khoản (đặc tả 5.1, E.2 F01, GV-08): lọc vai trò, trạng thái, nhà máy; tìm username, họ tên,
// email; sắp xếp; phân trang Tất cả / 50 / 20 / 10. Quyền user.view kiểm ở Guard. Không có hash (BR-29).
import { Inject, Injectable } from '@nestjs/common';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import type { RoleCode } from '../domain/AuthUser.js';
import { USER_ACCOUNT_REPOSITORY, type UserAccount, type UserAccountRepository, type UserSortColumn } from '../ports.js';

export interface ListUsersInput {
  page: PageRequest;
  role?: RoleCode;
  isActive?: boolean;
  factoryId?: number;
}

export interface ListUsersResult {
  items: UserAccount[];
  meta: PageMeta;
}

@Injectable()
export class ListUsersService {
  constructor(@Inject(USER_ACCOUNT_REPOSITORY) private readonly accounts: UserAccountRepository) {}

  async execute(input: ListUsersInput): Promise<ListUsersResult> {
    const { page } = input;
    const { items, totalItems } = await this.accounts.list({
      search: page.search,
      role: input.role,
      isActive: input.isActive,
      factoryId: input.factoryId,
      // Controller đã giới hạn sort theo USER_SORT_COLUMNS.
      sort: (page.sort as UserSortColumn | undefined) ?? 'username',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items, meta: buildPageMeta(page, totalItems) };
  }
}
