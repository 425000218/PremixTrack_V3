// Use case: danh mục mã quyền cho ma trận ở màn hình Phân quyền (A1; quyền role.view). Danh mục là hằng số trong code.
import { Injectable } from '@nestjs/common';
import { permissionCatalog, type PermissionCatalog } from '../domain/permissionCatalog.js';

@Injectable()
export class ListPermissionsService {
  execute(): PermissionCatalog {
    return permissionCatalog();
  }
}
