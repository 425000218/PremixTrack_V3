// Chọn dự báo cho cặp (nhà máy, NL) tại ngày chốt C (BR-55, thay BR-14; BR-56, BR-57). Hàm thuần: ngày chốt là tham số, không
// đọc giờ hệ thống (G3, G4, G9). Đây là NƠI DUY NHẤT chọn version dự báo; SQL chỉ trả dữ liệu thô (usp_Position_LoadSnapshot tập 13 → 15).
//
// 1. Lựa chọn của người dùng: trong các dòng chọn của nhà máy có EffectiveDate <= C, lấy dòng có EffectiveDate lớn nhất (bằng nhau:
//    SelectionID lớn nhất, như BR-05b). Dòng "về mặc định" (versionDate rỗng) hoặc không có dòng nào → bước 2. Dòng chọn version V thì
//    dùng V khi V <= C và V còn dòng của nhà máy trong tháng; ngược lại → bước 2 (giữ giới hạn <= C, Q-074).
// 2. Mặc định: V = versionDate lớn nhất <= C trong các version CÓ dòng của nhà máy trong tháng.
// 3. Số của cặp = dòng (V, nhà máy, NL); vắng → không có dự báo (không lấy version khác). Khi không có số thì cũng không có
//    versionDate và nguồn, để cờ "Forecast mới hơn số sửa tay" (BR-05a) không gắn cho cặp không có dự báo.

export type ForecastSource = 'DEFAULT' | 'SELECTED';

/** Một version có dòng của nhà máy trong tháng đang xét (SP đã lọc theo tháng của C). */
export interface ForecastVersionRef {
  factoryId: number;
  /** YYYY-MM-DD. */
  versionDate: string;
}

/** Một dòng dự báo của version đã nạp. */
export interface ForecastRowRaw {
  factoryId: number;
  materialId: number;
  versionDate: string;
  qtyKg: number;
}

/** Một dòng trong lịch sử chọn file chốt (chỉ thêm dòng, BR-57). versionDate null = "về mặc định". */
export interface ForecastSelectionRaw {
  selectionId: number;
  factoryId: number;
  versionDate: string | null;
  effectiveDate: string;
}

export interface ForecastPick {
  versionDate: string;
  source: ForecastSource;
}

export interface PairForecast {
  qtyKg: number | null;
  versionDate: string | null;
  source: ForecastSource | null;
}

/** Version đang dùng của nhà máy tại C, hoặc null khi nhà máy chưa có version nào <= C. */
export function pickForecastVersion(
  factoryId: number,
  snapshotDate: string,
  versions: ForecastVersionRef[],
  selections: ForecastSelectionRaw[],
): ForecastPick | null {
  const own = new Set(versions.filter((v) => v.factoryId === factoryId && v.versionDate <= snapshotDate).map((v) => v.versionDate));

  const applied = selections
    .filter((s) => s.factoryId === factoryId && s.effectiveDate <= snapshotDate)
    .reduce<ForecastSelectionRaw | null>(
      (best, s) =>
        best === null || s.effectiveDate > best.effectiveDate || (s.effectiveDate === best.effectiveDate && s.selectionId > best.selectionId)
          ? s
          : best,
      null,
    );
  if (applied !== null && applied.versionDate !== null && own.has(applied.versionDate)) {
    return { versionDate: applied.versionDate, source: 'SELECTED' };
  }

  let latest: string | null = null;
  for (const d of own) if (latest === null || d > latest) latest = d;
  return latest === null ? null : { versionDate: latest, source: 'DEFAULT' };
}

/** Dự báo tháng của cặp tại C theo BR-55; chỉ dòng của đúng version đã chọn cho nhà máy. */
export function selectForecast(
  factoryId: number,
  materialId: number,
  snapshotDate: string,
  versions: ForecastVersionRef[],
  rows: ForecastRowRaw[],
  selections: ForecastSelectionRaw[],
): PairForecast {
  const pick = pickForecastVersion(factoryId, snapshotDate, versions, selections);
  if (pick === null) return { qtyKg: null, versionDate: null, source: null };
  const row = rows.find((r) => r.factoryId === factoryId && r.materialId === materialId && r.versionDate === pick.versionDate);
  return row === undefined ? { qtyKg: null, versionDate: null, source: null } : { qtyKg: row.qtyKg, versionDate: pick.versionDate, source: pick.source };
}
