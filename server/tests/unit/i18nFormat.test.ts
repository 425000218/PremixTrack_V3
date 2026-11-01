// Định dạng số, ngày giờ hiển thị (AC-ALL-04.5): client/src/i18n/format.ts là hàm thuần. MỘT quy ước cho cả VI và EN:
// số 1,234.5; ngày giờ dd/MM/yyyy HH:mm theo múi giờ TRUYỀN VÀO. Đáp án tính tay ghi cạnh từng ca.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface Formatters {
  kg(v: number | null | undefined): string;
  dec(v: number | null | undefined, max?: number): string;
  day1(v: number | null | undefined): string;
  int(v: number | null | undefined): string;
  dateTime(value: string | Date | null | undefined, timeZone: string): string;
  date(value: string | Date | null | undefined, timeZone: string): string;
}
interface FormatModule {
  NUMBER_LOCALE: string;
  createFormatters(): Formatters;
}
const modulePath = path.resolve(__dirname, '../../../client/src/i18n/format.ts');
const { NUMBER_LOCALE, createFormatters } = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as FormatModule;

const fmt = createFormatters();
const VN = 'Asia/Ho_Chi_Minh'; // UTC+7 quanh năm (APP_TIMEZONE mặc định); chỉ là THAM SỐ của test, format.ts không biết múi giờ nào

describe('số theo một quy ước 1,234.5', () => {
  it('AC-ALL-04.5: quy ước số là en-US (một quy ước cho cả vi và en, không phụ thuộc ngôn ngữ giao diện)', () => {
    expect(NUMBER_LOCALE).toBe('en-US');
  });

  it('AC-ALL-04.5: 1234.5 → "1,234.5" (dec); 1234 → "1,234" (kg, int)', () => {
    expect(fmt.dec(1234.5)).toBe('1,234.5');
    expect(fmt.kg(1234)).toBe('1,234');
    expect(fmt.int(1234567)).toBe('1,234,567');
  });

  it('AC-ALL-04.5: dec cắt tối đa n số lẻ (mặc định 2): 1234.5678 → 1,234.57; n = 1 → 1,234.6; n = 0 → 1,235', () => {
    expect(fmt.dec(1234.5678)).toBe('1,234.57');
    expect(fmt.dec(1234.5678, 1)).toBe('1,234.6');
    expect(fmt.dec(1234.5678, 0)).toBe('1,235');
    expect(fmt.dec(2, 2)).toBe('2');
  });

  it('AC-ALL-04.5: day1 luôn đúng 1 số lẻ: 12 → 12.0; 3.25 → 3.3; 1234.5 → 1,234.5', () => {
    expect(fmt.day1(12)).toBe('12.0');
    expect(fmt.day1(3.25)).toBe('3.3');
    expect(fmt.day1(1234.5)).toBe('1,234.5');
  });

  it('AC-ALL-04.5: kg làm tròn về nguyên: 999.5 → 1,000; 0 → 0', () => {
    expect(fmt.kg(999.5)).toBe('1,000');
    expect(fmt.kg(0)).toBe('0');
  });

  it.each([null, undefined, Number.NaN, Number.POSITIVE_INFINITY])('AC-ALL-04.5: thiếu giá trị %s → "—"', (v) => {
    expect(fmt.kg(v)).toBe('—');
    expect(fmt.dec(v)).toBe('—');
    expect(fmt.day1(v)).toBe('—');
    expect(fmt.int(v)).toBe('—');
  });
});

describe('ngày giờ dd/MM/yyyy HH:mm theo múi giờ truyền vào', () => {
  // 2026-11-01T17:30:00Z. Asia/Ho_Chi_Minh = UTC+7 → 2026-11-02 00:30. Asia/Tokyo = UTC+9 → 02/11 02:30.
  // America/New_York: 01/11/2026 02:00 giờ hè kết thúc (đồng hồ lùi), 17:30Z là sau mốc đó nên UTC-5 → 12:30 ngày 01/11.
  const instant = '2026-11-01T17:30:00Z';

  it('AC-ALL-04.5: cùng một thời điểm, múi giờ khác thì ngày giờ khác (không đọc múi giờ máy)', () => {
    expect(fmt.dateTime(instant, VN)).toBe('02/11/2026 00:30');
    expect(fmt.dateTime(instant, 'Asia/Tokyo')).toBe('02/11/2026 02:30');
    expect(fmt.dateTime(instant, 'America/New_York')).toBe('01/11/2026 12:30');
    expect(fmt.dateTime(instant, 'UTC')).toBe('01/11/2026 17:30');
  });

  it('AC-ALL-04.5: nửa đêm là 00:00, không phải 24:00; ngày, tháng, giờ, phút luôn đủ 2 chữ số', () => {
    // 2026-03-04T17:00:00Z = 2026-03-05 00:00 giờ VN
    expect(fmt.dateTime('2026-03-04T17:00:00Z', VN)).toBe('05/03/2026 00:00');
    // 2026-01-02T03:04:00Z = 10:04 giờ VN
    expect(fmt.dateTime('2026-01-02T03:04:00Z', VN)).toBe('02/01/2026 10:04');
  });

  it('AC-ALL-04.5: nhận cả Date; offset trong chuỗi ISO được tôn trọng', () => {
    expect(fmt.dateTime(new Date(Date.UTC(2026, 10, 1, 17, 30)), VN)).toBe('02/11/2026 00:30');
    expect(fmt.dateTime('2026-11-02T00:30:00+07:00', 'UTC')).toBe('01/11/2026 17:30');
  });

  it('AC-ALL-04.5: date() chỉ lấy ngày theo múi giờ: 17:30Z ngày 01/11 là 02/11 ở giờ VN', () => {
    expect(fmt.date(instant, VN)).toBe('02/11/2026');
    expect(fmt.date(instant, 'UTC')).toBe('01/11/2026');
  });

  it('AC-ALL-04.5: chuỗi chỉ-ngày YYYY-MM-DD (ngày nghiệp vụ) giữ nguyên ngày ở mọi múi giờ, không lệch', () => {
    expect(fmt.date('2026-11-01', VN)).toBe('01/11/2026');
    expect(fmt.date('2026-11-01', 'America/Los_Angeles')).toBe('01/11/2026');
    expect(fmt.date('2026-11-01', 'Pacific/Kiritimati')).toBe('01/11/2026');
  });

  it.each([null, undefined, '', 'không phải ngày'])('AC-ALL-04.5: thiếu hoặc không đọc được (%j) → "—"', (v) => {
    expect(fmt.dateTime(v, VN)).toBe('—');
    expect(fmt.date(v, VN)).toBe('—');
  });
});

describe('ca biên và lỗi của fmt', () => {
  it('AC-ALL-04.5: số âm và rất lớn: -1234.5 → "-1,234.5"; 1e15 → "1,000,000,000,000,000"', () => {
    expect(fmt.dec(-1234.5)).toBe('-1,234.5');
    expect(fmt.kg(-1500)).toBe('-1,500');
    expect(fmt.kg(1e15)).toBe('1,000,000,000,000,000');
  });

  it('AC-ALL-04.5: -0 và số âm nhỏ làm tròn về 0 không hiện "-0"', () => {
    expect(fmt.kg(-0)).toBe('0');
    expect(fmt.kg(-0.4)).toBe('0');
    expect(fmt.dec(-0.001)).toBe('0');
    expect(fmt.day1(-0.01)).toBe('0.0');
    expect(fmt.kg(-0.6)).toBe('-1');
  });

  it('AC-ALL-04.5: múi giờ lạ không làm văng lỗi, hiện "—"', () => {
    expect(() => fmt.dateTime('2026-11-01T17:30:00Z', 'Khong/Co')).not.toThrow();
    expect(fmt.dateTime('2026-11-01T17:30:00Z', 'Khong/Co')).toBe('—');
    expect(fmt.date('2026-11-01T17:30:00Z', '')).toBe('—');
  });

  it('AC-ALL-04.5: Date không hợp lệ → "—"; năm nhuận 29/02/2028 giữ đúng ngày', () => {
    expect(fmt.dateTime(new Date('x'), VN)).toBe('—');
    expect(fmt.dateTime('2028-02-29T10:00:00Z', VN)).toBe('29/02/2028 17:00');
  });
});
