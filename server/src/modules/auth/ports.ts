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
  /** Quyền thật của vai trò (resolvePermissions: ADMIN đủ danh mục). */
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
}

/** Token bị thu hồi trước hạn: đăng xuất (một token) và đổi mật khẩu (mọi token phát tới mốc đó, chủ dự án chốt 16/10/2026). */
export interface TokenRevocationStore {
  revokeToken(tokenId: string, expiresAtMs: number): void;
  revokeUserTokensUpTo(userId: number, atMs: number): void;
  isRevoked(token: VerifiedToken, nowMs: number): boolean;
}

/** Thời điểm đăng nhập sai theo IP (đặc tả 5.1: 5 lần / 15 phút / IP). */
export interface LoginAttemptStore {
  failures(ip: string, nowMs: number): number[];
  recordFailure(ip: string, atMs: number): void;
}

/** Phần AuthUser của người dùng phiên, dùng cho các hàm domain canAccessFactory, factoryScope, hasPermission. */
export function toAuthUser(user: SessionUser): AuthUser {
  const { userId, username, role, factoryScope, factoryIds, permissions } = user;
  return { userId, username, role, factoryScope, factoryIds, permissions };
}

export const AUTH_USER_REPOSITORY = Symbol('AuthUserRepository');
export const PASSWORD_HASHER = Symbol('PasswordHasher');
export const TOKEN_SERVICE = Symbol('TokenService');
export const TOKEN_REVOCATION_STORE = Symbol('TokenRevocationStore');
export const LOGIN_ATTEMPT_STORE = Symbol('LoginAttemptStore');
