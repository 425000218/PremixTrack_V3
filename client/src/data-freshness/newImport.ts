// So hai lần đọc /data-freshness: có đợt nạp mới không (AC-ALL-09.5). File THUẦN. Chỉ so chuỗi bằng nhau, không tính ngày (G3, AC-LAY-08.5).

interface ImportMarks {
  imports: { batchType: string; latestSnapshotDate: string | null; lastImportedAt: string | null }[];
}

const marksOf = (f: ImportMarks) => JSON.stringify(f.imports.map((i) => [i.batchType, i.latestSnapshotDate, i.lastImportedAt]));

/** Lần đọc đầu (`prev` null) chưa có gì để so: không coi là mới. */
export function hasNewImport(prev: ImportMarks | null, next: ImportMarks): boolean {
  return prev !== null && marksOf(prev) !== marksOf(next);
}
