// Use case: đăng xuất (đặc tả 5.1 "Hủy phiên", AC-01.07). JWT Bearer không có phiên ở server, nên token đang dùng được
// ghi vào danh sách thu hồi tới khi tự hết hạn; mọi request sau bằng token đó → 401. Không có token hoặc token đã
// hỏng / hết hạn: không có gì để hủy, vẫn coi là đăng xuất xong (route đăng xuất không yêu cầu đăng nhập, đặc tả 3.4).
import { Inject, Injectable } from '@nestjs/common';
import { UnauthorizedError } from '../../../common/errors.js';
import { TOKEN_REVOCATION_STORE, TOKEN_SERVICE, type TokenRevocationStore, type TokenService } from '../ports.js';

@Injectable()
export class LogoutService {
  constructor(
    @Inject(TOKEN_SERVICE) private readonly tokens: TokenService,
    @Inject(TOKEN_REVOCATION_STORE) private readonly revoked: TokenRevocationStore,
  ) {}

  execute(bearerToken: string | null): void {
    if (!bearerToken) return;
    try {
      const token = this.tokens.verify(bearerToken);
      this.revoked.revokeToken(token.tokenId, token.expiresAtMs);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
    }
  }
}
