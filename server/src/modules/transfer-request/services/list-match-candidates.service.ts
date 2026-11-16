// Use case: gợi ý khớp TO cho một đề nghị điều chuyển (US-SUP-13; BR-65, BR-66; AC-SUP-13.7, .10). Quyền transfer-request.view kiểm ở Guard.
// Thứ tự: đề nghị có (404) → thuộc phạm vi (403: bên cho hoặc bên nhận thuộc nhà máy gán, G5) → SP trả dòng TO thô → domain lọc theo BR-65.
// Chỉ GỢI Ý; người dùng xác nhận bằng PUT .../status (MATCHED + số TO). Đề nghị đã ở trạng thái cuối vẫn xem được (danh sách rỗng hay không do SP).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../../../common/errors.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { selectMatchCandidates } from '../domain/matchCandidates.js';
import { TRANSFER_REQUEST_REPOSITORY, type MatchCandidateLine, type TransferRequestRepository } from '../ports.js';
import { canSeeRequest, REQUEST_OUT_OF_SCOPE } from './access.js';

export const TRANSFER_REQUEST_NOT_FOUND = 'Không có đề nghị điều chuyển này';

export interface ListMatchCandidatesInput {
  user: AuthUser;
  transferRequestId: number;
}

@Injectable()
export class ListMatchCandidatesService {
  constructor(@Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository) {}

  async execute(input: ListMatchCandidatesInput): Promise<MatchCandidateLine[]> {
    const request = await this.requests.findById(input.transferRequestId);
    if (!request) throw new NotFoundError(TRANSFER_REQUEST_NOT_FOUND);
    if (!canSeeRequest(input.user, request)) throw new ForbiddenError(REQUEST_OUT_OF_SCOPE);
    const lines = await this.requests.listMatchCandidates(request.transferRequestId);
    return selectMatchCandidates(request, lines);
  }
}
