// Gợi ý khớp TO với đề nghị điều chuyển SENT (F09, US-SUP-13; BR-65). Chỉ GỢI Ý: người dùng xác nhận mới chuyển MATCHED (BR-63).
// SP chọn dòng TO theo khóa; domain lọc lại bằng chính điều kiện BR-65 (một nơi nêu quy tắc) rồi bỏ trùng và xếp thứ tự.
// Điều kiện "số TO chưa gắn đề nghị MATCHED khác" do SP kiểm trong lúc chọn (cần đọc bảng đề nghị), không lặp ở đây.

export interface MatchRequestFacts {
  /** Ngày tạo đề nghị, YYYY-MM-DD. */
  requestDate: string;
  fromFactoryId: number;
  toFactoryId: number;
  materialId: number;
}

export interface MatchLineFacts {
  transferNumber: string;
  materialId: number;
  fromFactoryId: number;
  toFactoryId: number;
  /** Ngày chốt của lần nạp ghi dòng TO đó, YYYY-MM-DD. */
  batchSnapshotDate: string;
}

/**
 * BR-65: cùng nguyên liệu, cùng kho đi, cùng kho đến, lần nạp có ngày chốt ≥ ngày tạo đề nghị. Một dòng mỗi số TO (lần nạp mới nhất),
 * xếp theo ngày chốt mới trước rồi số TO.
 */
export function selectMatchCandidates<T extends MatchLineFacts>(request: MatchRequestFacts, lines: readonly T[]): T[] {
  const fit = lines.filter(
    (l) =>
      l.materialId === request.materialId &&
      l.fromFactoryId === request.fromFactoryId &&
      l.toFactoryId === request.toFactoryId &&
      l.batchSnapshotDate >= request.requestDate,
  );
  const sorted = [...fit].sort((a, b) =>
    a.batchSnapshotDate === b.batchSnapshotDate ? a.transferNumber.localeCompare(b.transferNumber, 'vi') : a.batchSnapshotDate < b.batchSnapshotDate ? 1 : -1,
  );
  const seen = new Set<string>();
  return sorted.filter((l) => {
    if (seen.has(l.transferNumber)) return false;
    seen.add(l.transferNumber);
    return true;
  });
}
