// Đổi qua lại giữa chữ dd/mm/yyyy người dùng thấy và giá trị ISO yyyy-mm-dd của logic, URL, API (AC-ALL-04.9). Hàm thuần: không DOM, không đồng hồ.

/** ISO yyyy-mm-dd → dd/mm/yyyy; rỗng hoặc không đúng dạng → ''. */
export function isoToDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Chữ gõ → ISO; nhận d/m/yyyy (ngăn bằng / - .) và ddmmyyyy; năm đủ 4 số, từ 1900; ngày không có thật → null. */
export function dmyToIso(text: string): string | null {
  const t = text.trim();
  const parts = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(t);
  const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!parts && !compact) return null;
  const [d, mo, y] = parts ? [+parts[1], +parts[3], +parts[4]] : [+compact![1], +compact![2], +compact![3]];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Đã gõ đủ "dd/mm/yyyy" (10 ký tự): đủ chắc để áp ngay, không phải chờ Enter hay rời ô. */
export const isFullDmy = (text: string): boolean => /^\d{2}\/\d{2}\/\d{4}$/.test(text);

/** Ngoài khoảng [min, max] (ISO; bỏ trống là không giới hạn). */
export function dateRangeIssue(iso: string, min?: string, max?: string): 'min' | 'max' | null {
  if (min && iso < min) return 'min';
  if (max && iso > max) return 'max';
  return null;
}
