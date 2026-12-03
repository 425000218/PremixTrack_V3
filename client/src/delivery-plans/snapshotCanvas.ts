// Vẽ ảnh "Chụp lịch" bằng canvas (US-DEL-02, theo snapshotCanvas.ts của bản FE, TASK-050): đầu trang (tiêu đề, dòng phạm vi, tuần, đơn vị tấn), chú giải
// chip nhà máy và NCC có trong ảnh, lịch tuần 7 cột (số chuyến + tổng tấn mỗi ngày, nhãn HÔM NAY), trong ngày là các KHỐI NCC, trong khối là thẻ chuyến
// (chip nhà máy, mã + tên NL, tấn, PO); ghi chú người chụp và chân ảnh ở dưới.
// Gọn (AC-DEL-02.12, 30/11/2026): ngày không có chuyến (cả Chủ nhật) để trống, không ghi chữ; ảnh chỉ MỘT NCC (`snapshotLayout`) bỏ khối NCC và dòng số chuyến
// vì NCC đã ghi ở đầu ảnh, thẻ chuyến đặt thẳng dưới tiêu đề ngày. Ngày không có chuyến cũng không ghi "0 t", "0 chuyến" (AC-DEL-02.13, `snapshotDaySummary`).
// Khác FE (AC-DEL-02.3): KHÔNG vẽ vạch/chữ trạng thái từng chuyến (Đủ, Một phần, Trễ suy ra từ số đã nhận) và chỉ một màu chip nhà máy (bản 3 chưa có bảng
// màu nhà máy). Luôn NỀN TRẮNG, màu cố định đọc từ --snapshot-* (brand.css). Chỉ nhận SnapshotModel nên không có tồn kho, mức, đã nhận/còn thiếu, ghi chú dòng.
// Không đọc đồng hồ: thời điểm chụp nằm trong `labels.footer` do nơi gọi truyền vào. Phải gọi `waitForSnapshotFonts` TRƯỚC khi vẽ (AC-DEL-02.7).
import { snapshotDaySummary, snapshotLayout, type SnapshotModel } from './snapshotModel';

export interface SnapshotLabels {
  title: string;
  /** Dòng phạm vi: "NM BD · NCC … · Tất cả loại hàng" (nhóm nguyên liệu thêm "· mã tên"). */
  scopeLine: string;
  /** Ví dụ "Tuần 19/10 – 25/10/2026". */
  week: string;
  /** "Đơn vị tính: tấn". */
  unit: string;
  /** "Tổng tuần: 12,5 t". */
  total: string;
  factoryLegend: string;
  supplierLegend: string;
  noPo: string;
  today: string;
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
  };
}
// Ký tự tiếng Việt viết bằng mã escape để font tập `vietnamese` được tải trước khi vẽ
const SAMPLE = `${String.fromCodePoint(0x1ebf, 0x103, 0xe2, 0xea, 0xf4, 0x1a1, 0x1b0, 0x111, 0x110, 0x1ea1, 0x1ec7, 0x1eef)} 0123456789 ABC abc`;

const CW = 210;
const PAD = 28;
const GAP = 10;
export const SNAPSHOT_WIDTH = PAD * 2 + CW * 7 + GAP * 6;
const HEADER_H = 100;
const LEGEND_LINE_H = 26;
const NOTE_LINE_H = 20;
const NAME_LINE_H = 15;
const BLOCK_H = 26;
const SCALE = 2;
/** Thẻ chuyến thụt dưới tiêu đề khối NCC, như tab Tuần (AC-DEL-02.14). */
const INDENT = 10;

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

interface LegendPiece {
  kind: 'label' | 'chip' | 'text';
  text: string;
  x: number;
  line: number;
}

/** Xếp chú giải (nhãn NHÀ MÁY, chip, nhãn NHÀ CUNG CẤP, tên NCC) thành nhiều dòng khi không đủ chỗ. */
function layoutLegend(ctx: CanvasRenderingContext2D, model: SnapshotModel, labels: SnapshotLabels, maxX: number): { pieces: LegendPiece[]; lines: number } {
  const pieces: LegendPiece[] = [];
  let x = PAD;
  let line = 0;
  const place = (kind: LegendPiece['kind'], text: string, w: number, after: number) => {
    if (x > PAD && x + w > maxX) {
      line += 1;
      x = PAD;
    }
    pieces.push({ kind, text, x, line });
    x += w + after;
  };
  ctx.font = `700 11px ${FONT}`;
  place('label', labels.factoryLegend, ctx.measureText(labels.factoryLegend).width, 12);
  for (const f of model.factories) place('chip', f, 38, 8);
  x += 20;
  ctx.font = `700 11px ${FONT}`;
  place('label', labels.supplierLegend, ctx.measureText(labels.supplierLegend).width, 12);
  ctx.font = `500 12px ${FONT}`;
  for (const s of model.suppliers) {
    const text = fit(ctx, `${s.code} · ${s.name}`, maxX - PAD);
    place('text', text, ctx.measureText(text).width, 22);
  }
  return { pieces, lines: line + 1 };
}

export function drawSnapshot(model: SnapshotModel, labels: SnapshotLabels, note: string): HTMLCanvasElement {
  const probe = document.createElement('canvas').getContext('2d');
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  if (!probe || !ctx) return cv;
  const W = SNAPSHOT_WIDTH;
  const C = readColors();
  const layout = snapshotLayout(model);
  const indent = layout.supplierBlocks ? INDENT : 0;
  const cardW = CW - 16 - indent;
  const innerW = cardW - 24; // chữ trong thẻ
  const blockH = layout.supplierBlocks ? BLOCK_H + 4 : 0; // thanh khối NCC + khoảng cách; ảnh một NCC không vẽ

  // Đo trước để biết chiều cao: tên nguyên liệu ngắt tối đa 2 dòng
  probe.font = `500 12px ${FONT}`;
  const cols = model.days.map((day) => ({
    day,
    blocks: day.suppliers.map((b) => ({
      b,
      cards: b.items.map((it) => {
        const nameLines = wrapText(probe, it.materialName, innerW, 2);
        return { it, nameLines, h: 8 + 18 + 8 + nameLines.length * NAME_LINE_H + 6 + 14 + 8 };
      }),
    })),
  }));
  const legend = layoutLegend(probe, model, labels, W - PAD);
  probe.font = `500 14px ${FONT}`;
  const noteLines = note.trim() ? wrapText(probe, note.trim(), W - PAD * 2, 3) : [];
  const noteH = noteLines.length ? noteLines.length * NOTE_LINE_H + 12 : 0;
  const colH = Math.max(150, ...cols.map((c) => 70 + c.blocks.reduce((h, k) => h + blockH + k.cards.reduce((a, card) => a + card.h + 6, 0) + 4, 0) + 8));
  const legendH = legend.lines * LEGEND_LINE_H + 14;
  const top = HEADER_H + legendH;
  const H = top + colH + 18 + noteH + 40;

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
  ctx.globalAlpha = 0.85;
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText(fit(ctx, labels.scopeLine, W - PAD * 2 - 340), PAD, 74);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'right';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(labels.week, W - PAD, 44);
  ctx.globalAlpha = 0.85;
  ctx.font = `500 14px ${FONT}`;
  ctx.fillText(`${labels.unit} · ${labels.total}`, W - PAD, 74);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';

  // Chú giải: chỉ nhà máy, NCC có trong ảnh
  for (const p of legend.pieces) {
    const y = HEADER_H + 30 + p.line * LEGEND_LINE_H;
    if (p.kind === 'label') {
      ctx.fillStyle = C.muted;
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(p.text, p.x, y);
    } else if (p.kind === 'chip') {
      roundRect(ctx, p.x, y - 13, 38, 19, 5);
      ctx.fillStyle = C.brand;
      ctx.fill();
      ctx.fillStyle = C.paper;
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x + 19, y + 1);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = C.ink;
      ctx.font = `500 12px ${FONT}`;
      ctx.fillText(p.text, p.x, y);
    }
  }

  // Bảy cột ngày
  cols.forEach(({ day, blocks }, d) => {
    const x = PAD + d * (CW + GAP);
    const sunday = d === 6;
    roundRect(ctx, x, top, CW, colH, 10);
    ctx.fillStyle = sunday ? C.sunday : C.col;
    ctx.fill();
    ctx.strokeStyle = day.isToday ? C.brand : sunday ? C.sundayLine : C.line;
    ctx.lineWidth = day.isToday ? 2 : 1;
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.fillStyle = C.muted;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(`${labels.weekdays[d].toUpperCase()}${day.isToday ? `  · ${labels.today}` : ''}`, x + 12, top + 24);
    ctx.fillStyle = day.isToday ? C.brand : C.ink;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(labels.ddmm(day.iso), x + CW - 12, top + 26);
    ctx.textAlign = 'left';
    // Ngày không có chuyến: không vẽ số chuyến, không vẽ "0 t" (AC-DEL-02.13)
    const summary = snapshotDaySummary(layout, day);
    if (summary.tripCount) {
      ctx.fillStyle = C.muted;
      ctx.font = `400 12px ${FONT}`;
      ctx.fillText(labels.trips(day.trips), x + 12, top + 50);
    }
    if (summary.tons) {
      ctx.fillStyle = C.ink;
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${labels.tons(day.tons)} t`, x + CW - 12, top + 50);
      ctx.textAlign = 'left';
    }

    // Ngày không có chuyến (cả Chủ nhật): để trống, không ghi chữ (AC-DEL-02.12)
    let y = top + 64;
    for (const { b, cards } of blocks) {
      if (layout.supplierBlocks) {
        // Khối NCC: nền xám nhạt, tên (viết tắt nếu có) và tổng tấn của NCC trong ngày
        roundRect(ctx, x + 8, y, CW - 16, BLOCK_H, 6);
        ctx.fillStyle = C.line;
        ctx.fill();
        ctx.fillStyle = C.ink;
        ctx.font = `700 11px ${FONT}`;
        const blockTons = `${labels.tons(b.tons)} t`;
        ctx.textAlign = 'right';
        ctx.fillText(blockTons, x + CW - 16, y + 17);
        const blockTonsW = ctx.measureText(blockTons).width;
        ctx.textAlign = 'left';
        ctx.fillText(fit(ctx, b.shortName || b.supplierName || b.supplierCode, CW - 32 - blockTonsW - 8), x + 16, y + 17);
        y += BLOCK_H + 4;
      }
      const cardX = x + 8 + indent;
      if (indent) {
        // Vạch dọc mảnh từ dưới tiêu đề NCC tới hết thẻ cuối của khối (AC-DEL-02.14)
        const height = cards.reduce((a, card) => a + card.h + 6, 0) - 6;
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = C.brand;
        ctx.fillRect(x + 8, y - 4, 1.5, height + 4);
        ctx.globalAlpha = 1;
      }
      for (const { it, nameLines, h } of cards) {
        roundRect(ctx, cardX, y, cardW, h, 6);
        ctx.fillStyle = C.paper;
        ctx.fill();
        ctx.strokeStyle = C.line;
        ctx.stroke();
        // Chip nhà máy nhận
        roundRect(ctx, cardX + 8, y + 8, 38, 18, 4);
        ctx.fillStyle = C.brand;
        ctx.fill();
        ctx.fillStyle = C.paper;
        ctx.font = `700 11px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(it.factoryCode, cardX + 27, y + 21);
        // Số tấn (phải) rồi mã NL (giữa chip và số tấn). Mọi thứ trong thẻ neo theo cardX để không tràn khi thẻ thụt
        ctx.fillStyle = C.ink;
        ctx.font = `700 15px ${FONT}`;
        ctx.textAlign = 'right';
        const tonsText = `${labels.tons(it.tons)} t`;
        ctx.fillText(tonsText, x + CW - 16, y + 22);
        const tonsW = ctx.measureText(tonsText).width;
        ctx.textAlign = 'left';
        ctx.fillStyle = C.muted;
        ctx.font = `400 11px ${MONO}`;
        ctx.fillText(fit(ctx, it.materialCode, cardW - 56 - tonsW - 8), cardX + 52, y + 21);
        // Tên nguyên liệu (tối đa 2 dòng) và PO
        ctx.fillStyle = C.ink;
        ctx.font = `500 12px ${FONT}`;
        nameLines.forEach((line, i) => ctx.fillText(line, cardX + 8, y + 26 + 8 + 12 + i * NAME_LINE_H - 4));
        ctx.fillStyle = C.muted;
        ctx.font = `400 11px ${MONO}`;
        ctx.fillText(fit(ctx, it.poNumber ?? labels.noPo, cardW - 16), cardX + 8, y + h - 10);
        y += h + 6;
      }
      y += 4;
    }
  });

  // Ghi chú người chụp (tùy chọn) dưới lịch, rồi chân ảnh
  if (noteLines.length) {
    ctx.fillStyle = C.ink;
    ctx.font = `500 14px ${FONT}`;
    noteLines.forEach((line, i) => ctx.fillText(line, PAD, top + colH + 18 + 14 + i * NOTE_LINE_H));
  }
  ctx.fillStyle = C.muted;
  ctx.font = `400 12px ${FONT}`;
  ctx.fillText(fit(ctx, labels.footer, W - PAD * 2), PAD, H - 16);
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
