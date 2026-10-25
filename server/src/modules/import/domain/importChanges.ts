// Quy tắc nạp bù và ghi chú lần nạp (BR-38). Chép từ PremixTrack-FE domain/importChanges.ts, chỉ lấy phần V3 dùng:
// bản 3 không có quyết định "thêm NL mới", "thêm cặp theo dõi" khi nạp (BR-21: mã lạ là lỗi dòng), nên không chép
// collectPairsNotInMaster, collectUnknownCodes, getUnresolvedErrors, decisionSummary. Hàm thuần; ngày là tham số.

/** Độ dài cột sys_Import_Batch.Notes. */
export const NOTES_MAX_LENGTH = 500;

/** BR-38: nạp bù khi ngày chốt của file nhỏ hơn ngày mới nhất đã có; cùng ngày không phải nạp bù (AG2). Ngày dạng YYYY-MM-DD. */
export function isBackfill(fileDate: string | null, latestDate: string | null): boolean {
  return fileDate !== null && latestDate !== null && fileDate < latestDate;
}

/** Ngày mới nhất trong danh sách (bỏ null); bộ 5 file lấy ngày lớn nhất của 5 loại (AG1). */
export function maxDate(dates: (string | null)[]): string | null {
  return dates.reduce<string | null>((m, d) => (d !== null && (m === null || d > m) ? d : m), null);
}

/** YYYY-MM-DD → dd/mm/yyyy (thông báo, ghi chú). */
export const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Cắt chuỗi về tối đa `max` ký tự, ký tự cuối là "…" khi bị cắt. */
export function truncateNotes(text: string, max = NOTES_MAX_LENGTH): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Ghi chú của writer (vd "Bỏ qua 3 dòng không phải RAW") nối với ghi chú nạp bù; tối đa 500 ký tự; rỗng → null. */
export function joinNotes(base: string | null, extra: string | null | undefined): string | null {
  const text = [base, extra].filter((s): s is string => !!s).join('; ');
  return text === '' ? null : truncateNotes(text);
}
