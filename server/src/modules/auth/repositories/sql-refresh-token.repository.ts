// Lớp 3: refresh token (Q-012, US-ALL-03) — chỉ gọi stored procedure usp_Auth_*RefreshToken qua ProcedureService, tham số khai kiểu.
// Chỉ nhận HASH (SHA-256 hex 64 ký tự), không bao giờ thấy chuỗi token gốc. Mốc thời gian do app truyền vào (G9).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { RefreshTokenRepository } from '../ports.js';

const REFUSED = 50401; // THROW 50401 của SP: token không dùng được (G7)

function sqlNumber(err: unknown): number | undefined {
  const e = err as { number?: unknown; originalError?: { info?: { number?: unknown } } };
  const n = e?.number ?? e?.originalError?.info?.number;
  return typeof n === 'number' ? n : undefined;
}

@Injectable()
export class SqlRefreshTokenRepository implements RefreshTokenRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async issue(userId: number, tokenHash: string, now: Date, expiresAt: Date, ipAddress: string | null): Promise<void> {
    await this.procedures.execute('usp_Auth_IssueRefreshToken', {
      UserID: { type: sql.Int, value: userId },
      TokenHash: { type: sql.Char(64), value: tokenHash },
      Now: { type: sql.DateTime2(0), value: now },
      ExpiresAt: { type: sql.DateTime2(0), value: expiresAt },
      IpAddress: { type: sql.NVarChar(45), value: ipAddress?.slice(0, 45) ?? null },
    });
  }

  async rotate(oldHash: string, newHash: string, now: Date, newExpiresAt: Date, ipAddress: string | null): Promise<number | null> {
    try {
      const [row] = await this.procedures.query<{ UserID: number }>('usp_Auth_RotateRefreshToken', {
        OldTokenHash: { type: sql.Char(64), value: oldHash },
        NewTokenHash: { type: sql.Char(64), value: newHash },
        Now: { type: sql.DateTime2(0), value: now },
        NewExpiresAt: { type: sql.DateTime2(0), value: newExpiresAt },
        IpAddress: { type: sql.NVarChar(45), value: ipAddress?.slice(0, 45) ?? null },
      });
      return row ? row.UserID : null;
    } catch (err) {
      // Mọi lý do từ chối (kể cả dùng lại token đã xoay vòng) đều là một câu trả lời duy nhất cho client; lỗi khác vẫn ném (500).
      if (sqlNumber(err) === REFUSED) return null;
      throw err;
    }
  }

  async revoke(tokenHash: string, now: Date): Promise<void> {
    await this.procedures.query('usp_Auth_RevokeRefreshToken', {
      TokenHash: { type: sql.Char(64), value: tokenHash },
      Now: { type: sql.DateTime2(0), value: now },
    });
  }

  async revokeAllForUser(userId: number, now: Date): Promise<void> {
    await this.procedures.query('usp_Auth_RevokeUserRefreshTokens', {
      UserID: { type: sql.Int, value: userId },
      Now: { type: sql.DateTime2(0), value: now },
    });
  }
}
