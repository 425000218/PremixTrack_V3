// Gọi API /users, /roles, /factories (F01b). Giao diện chỉ hiển thị kết quả; quyền, A7, phạm vi nhà máy kiểm ở server.
import { apiGet, apiGetCached, apiRequest, type ApiSuccess } from '../api/client';

export interface UserAccount {
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: string;
  roleName: string;
  factoryScope: 'ALL' | 'ASSIGNED';
  isActive: boolean;
  factoryIds: number[];
  createdAt: string;
  updatedAt: string;
}

export interface RoleOption {
  roleCode: string;
  roleName: string;
  factoryScope: 'ALL' | 'ASSIGNED';
  isSystem: boolean;
  userCount: number;
}

export interface FactoryOption {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  isActive: boolean;
}

export interface UserInput {
  fullName: string;
  email: string | null;
  role: string;
}

export function listUsers(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<UserAccount[]>> {
  return apiGet<UserAccount[]>(`/users?${queryString}`, signal);
}

export async function listRoles(): Promise<RoleOption[]> {
  return (await apiGet<RoleOption[]>('/roles?pageSize=all')).data;
}

/** Mọi nhà máy người gọi được thấy (A5), dùng làm ô chọn. */
export async function listFactories(): Promise<FactoryOption[]> {
  return (await apiGetCached<FactoryOption[]>('/factories?pageSize=all')).data; // cùng khóa với catalogApi.listFactoryOptions
}

export async function createUser(input: UserInput & { username: string; factoryIds: number[]; password: string }): Promise<UserAccount> {
  return (await apiRequest<UserAccount>('POST', '/users', { body: input })).data;
}

export async function updateUser(userId: number, input: UserInput & { isActive: boolean }): Promise<UserAccount> {
  return (await apiRequest<UserAccount>('PUT', `/users/${userId}`, { body: input })).data;
}

export async function setUserFactories(userId: number, factoryIds: number[]): Promise<UserAccount> {
  return (await apiRequest<UserAccount>('PUT', `/users/${userId}/factories`, { body: { factoryIds } })).data;
}

export async function resetUserPassword(userId: number, newPassword: string): Promise<void> {
  await apiRequest<null>('PUT', `/users/${userId}/password`, { body: { newPassword } });
}

export async function deleteUser(userId: number): Promise<void> {
  await apiRequest<null>('DELETE', `/users/${userId}`);
}
