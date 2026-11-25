// Cổng của module Số đếm thanh bên (B7). Service chỉ biết interface này; repository gọi SP ở lớp 3.

export interface NavCountFacts {
  /** Đề nghị mua đã gửi chưa khớp PO (SENT); null khi không hỏi. */
  sentPurchaseRequests: number | null;
  /** Đề nghị điều chuyển SENT; null khi không hỏi. */
  sentTransferRequests: number | null;
}

export interface NavCountsQuery {
  /** null = mọi nhà máy (vai trò ALL); khác null = chỉ nhà máy gán cho tài khoản này (G5). */
  onlyUserId: number | null;
  includePurchaseRequests: boolean;
  includeTransferRequests: boolean;
}

export interface NavCountsRepository {
  /** usp_Nav_Counts. */
  load(query: NavCountsQuery): Promise<NavCountFacts>;
}

export const NAV_COUNTS_REPOSITORY = Symbol('NAV_COUNTS_REPOSITORY');
