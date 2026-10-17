// Use case: danh sách vai trò (đặc tả 5.1 "Danh sách vai trò"). Bước 2 dùng làm ô chọn vai trò ở màn hình Tài khoản
// (plan TASK-B02 D2: quyền role.view hoặc user.view, kiểm ở Guard). Bước 14 thêm lọc, phân trang, quản lý vai trò.
import { Inject, Injectable } from '@nestjs/common';
import { ROLE_REPOSITORY, type RoleRepository, type RoleSummary } from '../ports.js';

@Injectable()
export class ListRolesService {
  constructor(@Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository) {}

  execute(): Promise<RoleSummary[]> {
    return this.roles.list();
  }
}
