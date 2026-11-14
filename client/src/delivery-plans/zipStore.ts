// Gom nhiều ảnh "Chụp lịch" vào một file ZIP để tải một lần (US-DEL-02, AC-DEL-02.4); không lưu ở server. Không nén (method 0, stored) nên không cần thư viện;
// PNG đã nén sẵn nên nén thêm cũng không giảm bao nhiêu. Chép từ zipStore.ts của bản FE (TASK-050), giữ nguyên thuật toán.

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Giờ đồng hồ (theo múi giờ ứng dụng) ghi vào ZIP cho mọi tệp. */
export interface ZipTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Mốc nhỏ nhất hợp lệ của định dạng ngày DOS. Ghi 0 (như bản FE) ra "tháng 0, ngày 0" không hợp lệ, công cụ giải nén hiện 1980-00-00. */
export const ZIP_EPOCH: ZipTime = { year: 1980, month: 1, day: 1, hour: 0, minute: 0, second: 0 };

/** Đổi sang cặp (ngày, giờ) DOS 16 bit: ngày = (năm − 1980) << 9 | tháng << 5 | ngày; giờ = giờ << 11 | phút << 5 | giây / 2. */
export function dosDateTime(t: ZipTime): { date: number; time: number } {
  const year = Math.min(Math.max(t.year, 1980), 2107);
  return {
    date: ((year - 1980) << 9) | (t.month << 5) | t.day,
    time: (t.hour << 11) | (t.minute << 5) | Math.floor(t.second / 2),
  };
}

/** Giờ đồng hồ của thời điểm `at` tại múi giờ `timeZone` (không đọc giờ hệ thống: `at` do nơi gọi truyền vào). */
export function zipTimeIn(at: Date, timeZone: string): ZipTime {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: n('year'), month: n('month'), day: n('day'), hour: n('hour'), minute: n('minute'), second: n('second') };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Tên trùng trong ZIP thì thêm -2, -3 trước đuôi .png. */
function uniqueNames(entries: ZipEntry[]): string[] {
  const seen = new Map<string, number>();
  return entries.map(({ name }) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    if (count === 1) return name;
    const dot = name.lastIndexOf('.');
    return `${name.slice(0, dot)}-${count}${name.slice(dot)}`;
  });
}

export function buildZip(entries: ZipEntry[], at: ZipTime = ZIP_EPOCH): Blob {
  const encoder = new TextEncoder();
  const { date, time } = dosDateTime(at);
  const names = uniqueNames(entries).map((n) => encoder.encode(n));
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  entries.forEach(({ data }, i) => {
    const name = names[i];
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // phiên bản cần đọc
    local.setUint16(6, 0x0800, true); // tên UTF-8
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, data.length, true);
    dir.setUint32(24, data.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);

    offset += 30 + name.length + data.length;
  });

  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}
