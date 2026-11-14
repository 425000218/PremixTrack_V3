// Vẽ ảnh "Chụp lịch" gửi một NCC bằng canvas (US-DEL-02, theo snapshotCanvas.ts của bản FE, TASK-050): lịch tuần 7 cột, thẻ chuyến theo nhà máy nhận.
// Luôn NỀN TRẮNG (ảnh gửi ra ngoài, không theo chế độ sáng/tối) và màu cố định, không đọc token CSS. Chỉ nhận SnapshotModel (snapshotModel.ts) nên không có
// tồn kho, mức cảnh báo, đã nhận/còn thiếu, ghi chú dòng hay NCC khác (AC-DEL-02.3). Không đọc đồng hồ: thời điểm chụp nằm trong `labels.footer` do nơi gọi truyền vào.
// Chữ dùng Roboto (font của ứng dụng, có tập tiếng Việt); phải gọi `waitForSnapshotFonts` TRƯỚC khi vẽ, nếu không canvas vẽ bằng font dự phòng (AC-DEL-02.7).
import type { SnapshotModel } from './snapshotModel';

export interface SnapshotLabels {
  title: string;
  /** Ví dụ "19/10 – 25/10/2026". */
  weekRange: string;
  unit: string;
  /** Dòng nhà máy ("Nhà máy nhận: BD"); null khi mọi nhà máy. */
  factoryLine: string | null;
  emptyDay: string;
  /** Nhãn cột Chủ nhật khi không có chuyến ("Không giao"). */
  sunday: string;
  noPo: string;
  trips: (n: number) => string;
  /** Chân ảnh, đã gồm thời điểm chụp. */
  footer: string;
  /** 7 nhãn Thứ 2 → CN. */
  weekdays: string[];
  ddmm: (iso: string) => string;
  tons: (n: number) => string;
}

const FONT = 'Roboto,"Segoe UI",system-ui,sans-serif';
const MONO = 'Consolas,monospace';
/** Màu cố định của ảnh, đọc từ biến --snapshot-* ở brand.css (ảnh nền trắng, không theo sáng/tối). */
function readColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    paper: v('--snapshot-paper'),
    ink: v('--snapshot-ink'),
    muted: v('--snapshot-muted'),
    line: v('--snapshot-line'),
    brand: v('--snapshot-brand'),
    col: v('--snapshot-col'),
    sunday: v('--snapshot-sunday'),
    sundayLine: v('--snapshot-sunday-line'),
    sundayInk: v('--snapshot-sunday-ink'),
  };
}
// Ký tự tiếng Việt viết bằng mã escape để font tập `vietnamese` được tải trước khi vẽ
const SAMPLE = `${String.fromCodePoint(0x1ebf, 0x103, 0xe2, 0xea, 0xf4, 0x1a1, 0x1b0, 0x111, 0x110, 0x1ea1, 0x1ec7, 0x1eef)} 0123456789 ABC abc`;

const CW = 190;
const PAD = 28;
const GAP = 10;
export const SNAPSHOT_WIDTH = PAD * 2 + CW * 7 + GAP * 6;
const HEADER_H = 108;
const NOTE_LINE_H = 20;
const NAME_LINE_H = 15;
const SCALE = 2;

/** Chờ Roboto tải xong (ba độ đậm, kèm ký tự tiếng Việt) rồi mới vẽ; lỗi tải font không chặn (canvas dùng font dự phòng). */
export async function waitForSnapshotFonts(): Promise<void> {
  try {
    await Promise.all(['400', '500', '700'].map((w) => document.fonts.load(`${w} 14px Roboto`, SAMPLE)));
    await document.fonts.ready;
  } catch {
    // font dự phòng
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cắt chữ vừa một dòng, thêm "…" khi dài. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > width) s = s.slice(0, -1);
  return `${s}…`;
}

/** Ngắt dòng theo từ (từ quá dài tự cắt theo ký tự); tối đa `maxLines`, dòng cuối thêm "…" nếu còn chữ. Tên dài xuống dòng, không tràn khỏi thẻ (AC-DEL-02.7). */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  const pushWord = (w: string) => {
    let rest = w;
    while (ctx.measureText(rest).width > width && rest.length > 1) {
      let k = rest.length - 1;
      while (k > 1 && ctx.measureText(rest.slice(0, k)).width > width) k -= 1;
      lines.push(rest.slice(0, k));
      rest = rest.slice(k);
    }
    cur = rest;
  };
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= width) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = '';
      pushWord(w);
    }
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines.length ? lines : [''];
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = fit(ctx, `${kept[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`, width);
  return kept;
}

export function drawSnapshot(model: SnapshotModel, labels: SnapshotLabels, note: string): HTMLCanvasElement {
  const probe = document.createElement('canvas').getContext('2d');
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  if (!probe || !ctx) return cv;
  const W = SNAPSHOT_WIDTH;
  const C = readColors();
  const innerW = CW - 16 - 24; // chữ trong thẻ

  // Đo trước để biết chiều cao: tên nguyên liệu ngắt tối đa 2 dòng
  probe.font = `500 12px ${FONT}`;
  const cols = model.days.map((d) => ({
    day: d,
    cards: d.items.map((it) => {
      const nameLines = wrapText(probe, it.materialName, innerW, 2);
      return { it, nameLines, h: 8 + 18 + 8 + nameLines.length * NAME_LINE_H + 6 + 14 + 8 };
    }),
  }));
  probe.font = `500 14px ${FONT}`;
  const noteLines = note.trim() ? wrapText(probe, note.trim(), W - PAD * 2, 3) : [];
  const noteH = noteLines.length ? noteLines.length * NOTE_LINE_H + 16 : 0;
  const colH = Math.max(150, ...cols.map((c) => 70 + c.cards.reduce((h, k) => h + k.h + 6, 0) + 8));
  const H = HEADER_H + noteH + 18 + colH + 52;

  cv.width = W * SCALE;
  cv.height = H * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // Đầu trang
  ctx.fillStyle = C.brand;
  ctx.fillRect(0, 0, W, HEADER_H);
  ctx.fillStyle = C.paper;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(labels.title, PAD, 44);
  ctx.font = `500 17px ${FONT}`;
  ctx.fillText(fit(ctx, `${model.supplierCode} · ${model.supplierName}`, W - PAD * 2 - 320), PAD, 74);
  if (labels.factoryLine) {
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(labels.factoryLine, PAD, 96);
  }
  ctx.textAlign = 'right';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(labels.weekRange, W - PAD, 44);
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText(`${labels.unit} · ${labels.tons(model.totalTons)} t`, W - PAD, 74);
  ctx.textAlign = 'left';

  // Ghi chú người chụp (tùy chọn)
  if (noteLines.length) {
    ctx.fillStyle = C.ink;
    ctx.font = `500 14px ${FONT}`;
    noteLines.forEach((line, i) => ctx.fillText(line, PAD, HEADER_H + 26 + i * NOTE_LINE_H));
  }

  // Bảy cột ngày
  const top = HEADER_H + noteH + 18;
  cols.forEach(({ day, cards }, d) => {
    const x = PAD + d * (CW + GAP);
    const sunday = d === 6;
    roundRect(ctx, x, top, CW, colH, 8);
    ctx.fillStyle = sunday ? C.sunday : C.col;
    ctx.fill();
    ctx.strokeStyle = sunday ? C.sundayLine : C.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = C.muted;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(labels.weekdays[d].toUpperCase(), x + 12, top + 24);
    ctx.fillStyle = C.ink;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(labels.ddmm(day.iso), x + CW - 12, top + 26);
    ctx.fillStyle = C.muted;
    ctx.font = `400 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(labels.trips(cards.length), x + 12, top + 50);
    ctx.fillStyle = C.ink;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${labels.tons(day.tons)} t`, x + CW - 12, top + 50);
    ctx.textAlign = 'left';

    let y = top + 64;
    if (cards.length === 0) {
      ctx.fillStyle = sunday ? C.sundayInk : C.muted;
      ctx.font = `italic 400 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(sunday ? labels.sunday : labels.emptyDay, x + CW / 2, y + 32);
      ctx.textAlign = 'left';
    }
    for (const { it, nameLines, h } of cards) {
      roundRect(ctx, x + 8, y, CW - 16, h, 6);
      ctx.fillStyle = C.paper;
      ctx.fill();
      ctx.strokeStyle = C.line;
      ctx.stroke();
      // Chip nhà máy nhận
      roundRect(ctx, x + 16, y + 8, 38, 18, 4);
      ctx.fillStyle = C.brand;
      ctx.fill();
      ctx.fillStyle = C.paper;
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(it.factoryCode, x + 35, y + 21);
      // Số tấn (phải) rồi mã NL (giữa chip và số tấn)
      ctx.fillStyle = C.ink;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'right';
      const tonsText = `${labels.tons(it.tons)} t`;
      ctx.fillText(tonsText, x + CW - 16, y + 22);
      const tonsW = ctx.measureText(tonsText).width;
      ctx.textAlign = 'left';
      ctx.fillStyle = C.muted;
      ctx.font = `400 11px ${MONO}`;
      ctx.fillText(fit(ctx, it.materialCode, CW - 16 - 40 - 16 - tonsW - 8), x + 60, y + 21);
      // Tên nguyên liệu (tối đa 2 dòng) và PO
      ctx.fillStyle = C.ink;
      ctx.font = `500 12px ${FONT}`;
      nameLines.forEach((line, i) => ctx.fillText(line, x + 16, y + 26 + 8 + 12 + i * NAME_LINE_H - 4));
      ctx.fillStyle = C.muted;
      ctx.font = `400 11px ${MONO}`;
      ctx.fillText(fit(ctx, it.poNumber ?? labels.noPo, CW - 16 - 16), x + 16, y + h - 10);
      y += h + 6;
    }
  });

  ctx.fillStyle = C.muted;
  ctx.font = `400 12px ${FONT}`;
  ctx.fillText(labels.footer, PAD, H - 20);
  return cv;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** Sao chép ảnh vào clipboard; false nếu trình duyệt chặn (nơi gọi báo cách khác: tải ảnh, AC-DEL-02.5). */
export async function copyCanvas(canvas: HTMLCanvasElement): Promise<boolean> {
  try {
    const blob = await canvasToBlob(canvas);
    if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}
