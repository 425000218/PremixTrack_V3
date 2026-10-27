// Gọi API /roles, /permissions (F01c). Giao diện chỉ hiển thị kết quả; quyền, A1 → A4 kiểm ở server.
import { apiGet, apiRequest, type ApiSuccess } from '../api/client';

export interface RoleView {
  roleCode: string;
  roleName: string;
  description: string | null;
  factoryScope: 'ALL' | 'ASSIGNED';
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}

export interface PermissionInfo {
  code: string;
  group: string;
  label: string;
  /** Thuộc bộ quyền cố định của ADMIN (A4). */
  adminFixed: boolean;
}

export interface PermissionCatalog {
  groups: { group: string; label: string }[];
  permissions: PermissionInfo[];
}

export interface RoleInput {
  roleName: string;
  description: string | null;
  factoryScope: 'ALL' | 'ASSIGNED';
  permissions: string[];
}

export function listRoles(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<RoleView[]>> {
  return apiGet<RoleView[]>(`/roles?${queryString}`, signal);
}

export async function getPermissionCatalog(signal?: AbortSignal): Promise<PermissionCatalog> {
  return (await apiGet<PermissionCatalog>('/permissions', signal)).data;
}

export async function createRole(input: RoleInput & { roleCode: string }): Promise<RoleView> {
  return (await apiRequest<RoleView>('POST', '/roles', { body: input })).data;
}

export async function updateRole(roleCode: string, input: RoleInput): Promise<RoleView> {
  return (await apiRequest<RoleView>('PUT', `/roles/${encodeURIComponent(roleCode)}`, { body: input })).data;
}

export async function deleteRole(roleCode: string): Promise<void> {
  await apiRequest<null>('DELETE', `/roles/${encodeURIComponent(roleCode)}`);
}
