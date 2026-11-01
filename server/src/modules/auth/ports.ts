// Interface lớp Repository mà các service xác thực dùng (Controller → Service ← Repository, đặc tả E.0).
// Cài đặt: repositories/ (EXEC usp_Auth_*), infrastructure/ (bcrypt, JWT, kho trong bộ nhớ). Module gắn bằng DI token.
import type { AuthUser, FactoryScope, RoleCode } from './domain/AuthUser.js';
import type { Permission } from './domain/permissions.js';

/** Người dùng của phiên, trả ra API (/auth/login, /auth/me). Không có hash, token (BR-29). */
export interface SessionUser {
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: RoleCode;
  /** Tên hiển thị của vai trò (sys_Role.RoleName). */
  roleName: string;
  /** Phạm vi nhà máy của vai trò (A3). */
  factoryScope: FactoryScope;
  isActive: boolean;
  /** Nhà máy được gán (sys_User_Factory), tăng dần. */
  factoryIds: number[];
  /** Quyền thật của vai trò (resolvePermissions: ADMIN bộ cố định). */
  permissions: Permission[];
}

/** Chỉ dùng trong service để so mật khẩu; không bao giờ trả ra API. */
export interface LoginCredentials {
  userId: number;
  username: string;
  passwordHash: string;
  isActive: boolean;
}

export interface NewInitialAdmin {
  username: string;
  fullName: string;
  email: string | null;
  passwordHash: string;
}

export interface AuthUserRepository {
  /** usp_Auth_GetUserForLogin: null khi không có tên đăng nhập này. */
  findCredentials(username: string): Promise<LoginCredentials | null>;
  /** usp_Auth_GetCurrentUser: người dùng + vai trò + phạm vi + nhà máy + quyền (A6). null khi không có hoặc dữ liệu vai trò sai. */
  findSessionUser(userId: number): Promise<SessionUser | null>;
  /** usp_Auth_ChangePassword: ghi hash mới + nhật ký trong một transaction. */
  changePassword(userId: number, passwordHash: string, ipAddress: string | null): Promise<void>;
  /** usp_Auth_CreateInitialAdmin: trả UserID mới. */
  createInitialAdmin(admin: NewInitialAdmin): Promise<number>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string): Promise<boolean>;
}

/** Token đã kiểm chữ ký và hạn. */
export interface VerifiedToken {
  userId: number;
  /** Mã riêng của token (jti), dùng để thu hồi khi đăng xuất. */
  tokenId: string;
  /** Thời điểm phát (iat, độ phân giải giây) đổi ra ms. */
  issuedAtMs: number;
  expiresAtMs: number;
}

export interface IssuedToken {
  token: string;
  /** Thời hạn tính bằng giây (JWT_EXPIRES_IN). */
  expiresInSeconds: number;
}

export interface TokenService {
  /**
   * Ký token chỉ chứa danh tính (sub = UserID, jti); vai trò, quyền đọc lại mỗi request (A6).
   * `issuedAfterMs`: token phải được coi là phát SAU mốc này (dùng ngay sau khi thu hồi mọi token cũ lúc đổi mật khẩu).
   */
  issue(userId: number, issuedAfterMs?: number): IssuedToken;
  /** Ném UnauthorizedError khi sai chữ ký, sai thuật toán, hết hạn hoặc thiếu trường. */
  verify(token: string): VerifiedToken;
  /** Sinh refresh token mới (chuỗi ngẫu nhiên, không phải JWT) phát tại `now`, hạn theo REFRESH_TOKEN_TTL_DAYS (Q-012). */
  newRefreshToken(now: Date): NewRefreshToken;
  /** SHA-256 hex của refresh token từ cookie; null khi chuỗi sai dạng (không cần hỏi CSDL). */
  hashRefreshToken(token: string): string | null;
}

/** Refresh token vừa sinh. `token` chỉ đi vào cookie; chỉ `hash` được lưu. */
export interface NewRefreshToken {
  token: string;
  hash: string;
  expiresAt: Date;
}

/** Phần refresh token của một phiên để Controller đặt cookie. Không bao giờ nằm trong body (Q-012). */
export interface RefreshCookieValue {
  token: string;
  expiresAt: Date;
}

/** usp_Auth_*RefreshToken (Q-012): chỉ nhận HASH, mốc thời gian do app truyền vào (G9). */
export interface RefreshTokenRepository {
  /** usp_Auth_IssueRefreshToken: lưu token mới của người dùng còn hoạt động. */
  issue(userId: number, tokenHash: string, now: Date, expiresAt: Date, ipAddress: string | null): Promise<void>;
  /**
   * usp_Auth_RotateRefreshToken: một transaction đánh dấu token cũ đã dùng và lưu token mới; trả UserID.
   * null khi bị từ chối (không có, hết hạn, đã thu hồi, tài khoản khóa, hoặc token đã dùng bị trình lại: lúc đó SP đã thu hồi mọi token của người đó).
   */
  rotate(oldHash: string, newHash: string, now: Date, newExpiresAt: Date, ipAddress: string | null): Promise<number | null>;
  /** usp_Auth_RevokeRefreshToken: thu hồi một token (đăng xuất); không có thì bỏ qua. */
  revoke(tokenHash: string, now: Date): Promise<void>;
  /** usp_Auth_RevokeUserRefreshTokens: thu hồi mọi token còn hiệu lực của người dùng. */
  revokeAllForUser(userId: number, now: Date): Promise<void>;
}

/** Token bị thu hồi trước hạn: đăng xuất (một token) và đổi mật khẩu (mọi token phát tới mốc đó, chủ dự án chốt 16/10/2026). */
export interface TokenRevocationStore {
  revokeToken(tokenId: string, expiresAtMs: number): void;
  revokeUserTokensUpTo(userId: number, atMs: number): void;
  /** Mốc thu hồi mới nhất của người dùng (ms), undefined khi chưa có. */
  revokedUpTo(userId: number): number | undefined;
  isRevoked(token: VerifiedToken, nowMs: number): boolean;
}

/** Thời điểm đăng nhập sai theo IP (đặc tả 5.1: 5 lần / 15 phút / IP). */
export interface LoginAttemptStore {
  failures(ip: string, nowMs: number): number[];
  recordFailure(ip: string, atMs: number): void;
  /** Chạy fn lần lượt theo từng khóa (IP hoặc `user:<id>`): kiểm giới hạn rồi ghi lần sai không bị request song song chen vào (RS-02, RS-07). */
  exclusive<T>(key: string, fn: () => Promise<T>): Promise<T>;
}

/** Phần AuthUser của người dùng phiên, dùng cho các hàm domain canAccessFactory, factoryScope, hasPermission. */
export function toAuthUser(user: SessionUser): AuthUser {
  const { userId, username, role, factoryScope, factoryIds, permissions } = user;
  return { userId, username, role, factoryScope, factoryIds, permissions };
}

// ----- Quản lý tài khoản (F01b, plan TASK-B02) -----

/** Tài khoản trả ra API quản lý tài khoản. Không có hash (BR-29). */
export interface UserAccount {
  userId: number;
  username: string;
  fullName: string;
  email: string | null;
  role: RoleCode;
  roleName: string;
  factoryScope: FactoryScope;
  isActive: boolean;
  factoryIds: number[];
  /** ISO 8601 (UTC). */
  createdAt: string;
  updatedAt: string;
}

/** Cột sắp xếp cho phép của danh sách tài khoản (plan D7). */
export const USER_SORT_COLUMNS = ['username', 'fullName', 'role', 'isActive', 'createdAt'] as const;
export type UserSortColumn = (typeof USER_SORT_COLUMNS)[number];

export interface UserListFilter {
  search?: string;
  role?: RoleCode;
  isActive?: boolean;
  factoryId?: number;
  sort: UserSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = tất cả. */
  limit: number | null;
}

/** Người thao tác, ghi vào nhật ký cùng transaction với thao tác. */
export interface AuditActor {
  userId: number;
  username: string;
  ipAddress: string | null;
}

export interface NewUserAccount {
  username: string;
  passwordHash: string;
  fullName: string;
  email: string | null;
  role: RoleCode;
  factoryIds: number[];
}

export interface UserAccountChanges {
  fullName: string;
  email: string | null;
  role: RoleCode;
  isActive: boolean;
}

/** Một loại dữ liệu tài khoản đã có (D3): mã loại trong usp_User_Delete + số dòng. */
export interface UserDataUsageRow {
  kind: string;
  count: number;
}

export interface UserAccountRepository {
  /** usp_User_List. */
  list(filter: UserListFilter): Promise<{ items: UserAccount[]; totalItems: number }>;
  /** usp_User_Get: null khi không có. */
  findById(userId: number): Promise<UserAccount | null>;
  /** usp_User_Create: trả UserID mới. */
  create(account: NewUserAccount, actor: AuditActor): Promise<number>;
  /** usp_User_Update. */
  update(userId: number, changes: UserAccountChanges, actor: AuditActor): Promise<void>;
  /** usp_User_SetFactories. */
  setFactories(userId: number, factoryIds: number[], actor: AuditActor): Promise<void>;
  /** usp_User_SetPassword. */
  setPassword(userId: number, passwordHash: string, actor: AuditActor): Promise<void>;
  /** usp_User_Delete: rỗng = đã xóa; có dòng = đã có dữ liệu, không xóa (D3). */
  delete(userId: number, actor: AuditActor): Promise<UserDataUsageRow[]>;
}

export interface RoleSummary {
  roleCode: RoleCode;
  roleName: string;
  description: string | null;
  factoryScope: FactoryScope;
  isSystem: boolean;
  /** Quyền thật (resolvePermissions: ADMIN bộ cố định, A4). */
  permissions: Permission[];
  userCount: number;
}

/** Cột sắp xếp cho phép của danh sách vai trò (F01c). */
export const ROLE_SORT_COLUMNS = ['roleCode', 'roleName', 'factoryScope', 'userCount'] as const;
export type RoleSortColumn = (typeof ROLE_SORT_COLUMNS)[number];

export interface RoleListFilter {
  search?: string;
  factoryScope?: FactoryScope;
  sort: RoleSortColumn;
  order: 'asc' | 'desc';
  offset: number;
  /** null = tất cả. */
  limit: number | null;
}

export interface NewRole {
  roleCode: RoleCode;
  roleName: string;
  description: string | null;
  factoryScope: FactoryScope;
  permissions: Permission[];
}

/** Mã vai trò là khóa, không đổi (A2): chỉ tên, mô tả, phạm vi, quyền. */
export type RoleChanges = Omit<NewRole, 'roleCode'>;

export interface RoleRepository {
  /** usp_Role_List: lọc, tìm, sắp xếp, phân trang. */
  page(filter: RoleListFilter): Promise<{ items: RoleSummary[]; totalItems: number }>;
  /** usp_Role_Get: null khi không có. */
  findByCode(roleCode: RoleCode): Promise<RoleSummary | null>;
  /** usp_Role_Create: vai trò + quyền + nhật ký trong một transaction. */
  create(role: NewRole, actor: AuditActor): Promise<void>;
  /** usp_Role_Update: tên, mô tả, phạm vi, thay toàn bộ quyền + nhật ký trong một transaction. */
  update(roleCode: RoleCode, changes: RoleChanges, actor: AuditActor): Promise<void>;
  /** usp_Role_Delete: null = đã xóa; userCount > 0 = còn người dùng, không xóa (409). */
  delete(roleCode: RoleCode, actor: AuditActor): Promise<{ userCount: number } | null>;
}

export const AUTH_USER_REPOSITORY = Symbol('AuthUserRepository');
export const USER_ACCOUNT_REPOSITORY = Symbol('UserAccountRepository');
export const ROLE_REPOSITORY = Symbol('RoleRepository');
export const PASSWORD_HASHER = Symbol('PasswordHasher');
export const TOKEN_SERVICE = Symbol('TokenService');
export const TOKEN_REVOCATION_STORE = Symbol('TokenRevocationStore');
export const LOGIN_ATTEMPT_STORE = Symbol('LoginAttemptStore');
export const REFRESH_TOKEN_REPOSITORY = Symbol('RefreshTokenRepository');
