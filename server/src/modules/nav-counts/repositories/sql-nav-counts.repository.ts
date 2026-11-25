// Lớp 3: gọi usp_Nav_Counts (B7). Không quy tắc nghiệp vụ: chỉ đổi dòng SQL sang kiểu của cổng.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { NavCountFacts, NavCountsQuery, NavCountsRepository } from '../ports.js';

interface NavCountsRow {
  SentPurchaseRequests: number | string | null;
  SentTransferRequests: number | string | null;
}

const toCount = (value: number | string | null | undefined): number | null => (value === null || value === undefined ? null : Number(value));

@Injectable()
export class SqlNavCountsRepository implements NavCountsRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(query: NavCountsQuery): Promise<NavCountFacts> {
    const [row] = await this.procedures.query<NavCountsRow>('usp_Nav_Counts', {
      OnlyUserID: { type: sql.Int, value: query.onlyUserId },
      IncludePurchaseRequests: { type: sql.Bit, value: query.includePurchaseRequests },
      IncludeTransferRequests: { type: sql.Bit, value: query.includeTransferRequests },
    });
    return { sentPurchaseRequests: toCount(row?.SentPurchaseRequests), sentTransferRequests: toCount(row?.SentTransferRequests) };
  }
}
