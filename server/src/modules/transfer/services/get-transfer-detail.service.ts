// Use case: chi tiết một TO (plan TASK-TO, US-TO-03, US-TO-04). Không có dòng → 404; ASSIGNED mà không dòng nào chạm
// nhà máy được gán → 403 (BR-45), không trả dữ liệu nào.
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../../../common/errors.js';
import { canAccessFactory, type AuthUser } from '../../auth/domain/AuthUser.js';
import { transferDisplayStatus, type TransferDisplayStatus } from '../domain/transferStatus.js';
import { TRANSFER_REPOSITORY, type TransferRepository } from '../ports.js';
import { toTransferLineView, type TransferLineView } from './transfer-view.js';

export const TRANSFER_NOT_FOUND = 'Không tìm thấy TO';
export const TRANSFER_OUT_OF_SCOPE = 'TO không thuộc nhà máy được gán cho tài khoản';

export interface TransferDetail {
  transferNumber: string;
  /** Kho đi và kho đến của dòng đầu tiên; file TO mẫu có một cặp kho cho mỗi số TO. */
  fromFactoryId: number;
  fromFactoryCode: string;
  toFactoryId: number;
  toFactoryCode: string;
  displayStatus: TransferDisplayStatus;
  snapshotDate: string | null;
  lines: TransferLineView[];
}

@Injectable()
export class GetTransferDetailService {
  constructor(@Inject(TRANSFER_REPOSITORY) private readonly transfers: TransferRepository) {}

  async execute(input: { user: AuthUser; transferNumber: string }): Promise<TransferDetail> {
    const { lines, context } = await this.transfers.findLines(input.transferNumber);
    if (lines.length === 0) throw new NotFoundError(TRANSFER_NOT_FOUND);

    const { user } = input;
    const touchesScope = lines.some(
      (l) => canAccessFactory(user, l.fromFactoryId) || canAccessFactory(user, l.toFactoryId),
    );
    if (!touchesScope) throw new ForbiddenError(TRANSFER_OUT_OF_SCOPE);

    const views = lines.map((l) => toTransferLineView(l, context));
    const head = lines[0];
    return {
      transferNumber: head.transferNumber,
      fromFactoryId: head.fromFactoryId,
      fromFactoryCode: head.fromFactoryCode,
      toFactoryId: head.toFactoryId,
      toFactoryCode: head.toFactoryCode,
      displayStatus: transferDisplayStatus(views.map((v) => v.displayStatus)) ?? 'NOT_SHIPPED',
      snapshotDate: context.snapshotDate,
      lines: views,
    };
  }
}
