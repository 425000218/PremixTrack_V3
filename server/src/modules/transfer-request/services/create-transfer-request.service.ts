// Use case: tạo đề nghị điều chuyển (US-SUP-13; BR-60, BR-63, BR-64, BR-66; AC-SUP-13.3, .4, .10). Thứ tự: phạm vi ALL (403) → dữ liệu (400:
// domain parseCreateBody — kg nguyên > 0, hai nhà máy khác nhau, ngày cần không trước hôm nay) → TÍNH LẠI dư của nhà máy cho bằng domain
// (LoadTransferSourcesService, không tin số từ client) → kg vượt dư (400, nêu số kg tối đa) → usp_TransferRequest_Create: SP sinh mã
// duy nhất dưới khóa, ghi đề nghị SENT và nhật ký trong MỘT transaction. "Hôm nay" (ngày tạo) lấy từ AppClock (G9); ngày cần bỏ trống →
// hôm nay + TransferLeadDays (BR-64). Trùng mã hiếm hoi (2627) → Exception Filter đổi thành 409.
//
// Hai request cùng lúc có thể cùng vượt dư: kiểm dư (đọc) và ghi nằm ở hai bước, không khóa chung. Chấp nhận có chủ đích: đề nghị do PLANNER tạo
// tay (ít người, ít lần), hậu quả chỉ là dư của nhà máy cho âm tạm thời — dư luôn tính lại mỗi lần (max(0, …)) và đề nghị SENT hiện ở danh sách
// để hủy. Khóa dư bắt buộc phải tính dư trong SP, trái G3; chưa có số đo thì không thêm cơ chế (rules.md mục Cách làm).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';
import { GetSystemConfigService } from '../../master-data/services/get-system-config.service.js';
import { checkAgainstSurplus, defaultNeedByDate, parseCreateBody } from '../domain/requestRules.js';
import { TRANSFER_REQUEST_REPOSITORY, type TransferRequestRecord, type TransferRequestRepository } from '../ports.js';
import { requireAllFactories } from './access.js';
import { LoadTransferSourcesService } from './load-transfer-sources.service.js';

export const DONOR_PAIR_NOT_SOURCE = 'Nhà máy cho không theo dõi nguyên liệu này, không có số tồn ở ngày chốt hoặc không dùng nguyên liệu (BR-60)';

export interface CreateTransferRequestInput {
  user: SessionUser;
  ipAddress: string | null;
  body: Record<string, unknown>;
}

@Injectable()
export class CreateTransferRequestService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(LoadTransferSourcesService) private readonly sources: LoadTransferSourcesService,
    @Inject(GetSystemConfigService) private readonly config: GetSystemConfigService,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: CreateTransferRequestInput): Promise<TransferRequestRecord> {
    const user = toAuthUser(input.user);
    requireAllFactories(user);

    const today = this.clock.today();
    const { transferLeadDays } = await this.config.execute();
    const parsed = parseCreateBody(input.body, today, defaultNeedByDate(today, transferLeadDays));
    if ('errors' in parsed) throw new ValidationError('Dữ liệu đề nghị điều chuyển không hợp lệ', parsed.errors);

    // Tính lại dư ở ngày chốt mới nhất (BR-63): cùng đường tính với đề xuất nguồn.
    const loaded = await this.sources.execute({ user, factoryId: parsed.toFactoryId, materialId: parsed.materialId });
    const donor = loaded.donors.find((d) => d.donor.factoryId === parsed.fromFactoryId);
    if (!donor) throw new ValidationError('Nhà máy cho không là nguồn hợp lệ', [{ field: 'fromFactoryId', message: DONOR_PAIR_NOT_SOURCE }]);
    const tooMuch = checkAgainstSurplus(parsed.requestedQtyKg, donor.surplusKg);
    if (tooMuch) throw new ValidationError('Số kg vượt lượng dư của nhà máy cho', [tooMuch]);

    const actor: AuditActor = { userId: input.user.userId, username: input.user.username, ipAddress: input.ipAddress };
    const created = await this.requests.create(parsed, today, actor);
    const record = await this.requests.findById(created.transferRequestId);
    if (!record) throw new Error(`Không đọc lại được đề nghị ${created.transferRequestId} vừa tạo`);
    return record;
  }
}
