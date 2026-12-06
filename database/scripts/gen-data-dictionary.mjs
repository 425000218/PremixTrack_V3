// Sinh từ điển dữ liệu và danh sách stored procedure cho docs/THIET-KE-CSDL.md.
// Không dùng thư viện ngoài; chỉ đọc file, không kết nối SQL Server.
//
// Chạy (ở gốc repo, Node >= 24):
//   node database/scripts/gen-data-dictionary.mjs           ghi lại các vùng sinh tự động trong docs/THIET-KE-CSDL.md
//   node database/scripts/gen-data-dictionary.mjs --check   không ghi; thoát mã 1 nếu file docs đã lệch schema/SP
//
// Nguồn: database/schema/PremixTrack_V3_Schema.sql (bảng, cột, ràng buộc, chỉ mục, chú thích cuối dòng và khối chú thích
// ngay trước CREATE TABLE) và database/procedures/**/*.sql (dòng "-- usp_X — mô tả" đầu file).
// Ý nghĩa cột lấy từ chú thích trong SQL; cột không có chú thích để trống, không suy đoán.
// Docs có các cặp thẻ <!-- BEGIN:tên --> ... <!-- END:tên --> (tên: thong-ke, erd, dictionary, procedures); script chỉ thay phần giữa.

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCHEMA = join(ROOT, 'database', 'schema', 'PremixTrack_V3_Schema.sql');
const PROC_DIR = join(ROOT, 'database', 'procedures');
const DOC = join(ROOT, 'docs', 'THIET-KE-CSDL.md');
const CHECK_ONLY = process.argv.includes('--check');

// ---------- Đọc schema ----------

/** Cắt chú thích cuối dòng "-- ..." (ngoài chuỗi N'...'). Trả [phần mã, chú thích]. */
function splitComment(line) {
  let inStr = false;
  for (let i = 0; i < line.length - 1; i++) {
    const c = line[i];
    if (c === "'") inStr = !inStr;
    if (!inStr && c === '-' && line[i + 1] === '-') return [line.slice(0, i).trimEnd(), line.slice(i + 2).trim()];
  }
  return [line.trimEnd(), ''];
}

const depthOf = (s) => {
  let d = 0;
  let inStr = false;
  for (const c of s) {
    if (c === "'") inStr = !inStr;
    else if (!inStr && c === '(') d++;
    else if (!inStr && c === ')') d--;
  }
  return d;
};

const lines = readFileSync(SCHEMA, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
const tables = [];
const alterFks = [];
const indexes = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const mt = /^CREATE TABLE dbo\.(\w+)\s*\(/.exec(line);
  if (mt) {
    // Khối chú thích ngay trước CREATE TABLE (bỏ dòng kẻ ====).
    const desc = [];
    for (let j = i - 1; j >= 0 && lines[j].startsWith('--'); j--) {
      if (/^-- =+/.test(lines[j])) break;
      desc.unshift(lines[j].replace(/^--\s?/, '').trim());
    }
    const t = { name: mt[1], desc: desc.join(' ').replace(/\s+/g, ' ').trim(), columns: [], constraints: [], indexes: [] };
    // Gom các mục (cột hoặc ràng buộc) trong thân bảng; mục có thể kéo dài nhiều dòng khi ngoặc chưa cân.
    let buf = '';
    let bufComment = [];
    let depth = 0;
    let k = i + 1;
    for (; k < lines.length; k++) {
      if (/^\);/.test(lines[k])) break;
      const [code, cm] = splitComment(lines[k]);
      if (cm) bufComment.push(cm);
      if (!code.trim()) continue;
      buf += (buf ? ' ' : '') + code.trim();
      depth += depthOf(code);
      if (depth === 0) {
        const item = buf.replace(/,$/, '').replace(/\s+/g, ' ').trim();
        pushItem(t, item, bufComment.join(' '));
        buf = '';
        bufComment = [];
      }
    }
    tables.push(t);
    i = k;
    continue;
  }
  const ma = /^ALTER TABLE dbo\.(\w+) ADD CONSTRAINT (\w+) FOREIGN KEY \(([^)]*)\) REFERENCES dbo\.(\w+)\(([^)]*)\)/.exec(line);
  if (ma) alterFks.push({ table: ma[1], name: ma[2], cols: ma[3], refTable: ma[4], refCols: ma[5] });
  const mi = /^CREATE (UNIQUE )?(NONCLUSTERED |CLUSTERED )?INDEX (\w+) ON dbo\.(\w+) \(([^)]*)\)(.*?);?\s*(?:--.*)?$/.exec(line);
  if (mi) indexes.push({ unique: !!mi[1], name: mi[3], table: mi[4], cols: mi[5], rest: mi[6].trim() });
}

/** Phân loại một mục trong thân CREATE TABLE. */
function pushItem(t, item, comment) {
  const mc = /^CONSTRAINT (\w+) (PRIMARY KEY|UNIQUE|FOREIGN KEY|CHECK)\s*(.*)$/.exec(item);
  if (mc) {
    const c = { name: mc[1], kind: mc[2], body: mc[3] };
    if (c.kind === 'FOREIGN KEY') {
      const m = /^\(([^)]*)\)\s*REFERENCES dbo\.(\w+)\(([^)]*)\)\s*(.*)$/.exec(c.body);
      if (m) Object.assign(c, { cols: m[1], refTable: m[2], refCols: m[3], action: m[4] });
    } else if (c.kind !== 'CHECK') {
      c.cols = /^\(([^)]*)\)/.exec(c.body)?.[1] ?? '';
    } else {
      c.expr = c.body.replace(/^\(/, '').replace(/\)$/, '');
    }
    c.comment = comment;
    t.constraints.push(c);
    return;
  }
  // Cột: tên, kiểu, phần còn lại.
  const m = /^(\w+)\s+([A-Za-z0-9_]+(?:\([^)]*\))?)\s*(.*)$/.exec(item);
  if (!m) throw new Error(`Không đọc được mục trong ${t.name}: ${item}`);
  const [, name, type, rest] = m;
  const col = { name, type, nullable: !/\bNOT NULL\b/.test(rest), identity: /\bIDENTITY\b/.test(rest), def: '', comment };
  const dm = /CONSTRAINT (\w+) DEFAULT\s+(.*?)(?=\s+(?:CONSTRAINT|CHECK|NOT NULL|NULL)\b|$)/.exec(rest);
  if (dm) col.def = dm[2].trim();
  const cm = /CONSTRAINT (\w+) CHECK\s*(.*)$/.exec(rest);
  if (cm) t.constraints.push({ name: cm[1], kind: 'CHECK', expr: cm[2].replace(/^\(/, '').replace(/\)$/, ''), comment: '' });
  t.columns.push(col);
}

for (const f of alterFks) {
  const t = tables.find((x) => x.name === f.table);
  t.constraints.push({ name: f.name, kind: 'FOREIGN KEY', cols: f.cols, refTable: f.refTable, refCols: f.refCols, action: '', comment: '' });
}
for (const ix of indexes) tables.find((x) => x.name === ix.table).indexes.push(ix);

// ---------- Dựng nội dung Markdown ----------

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const splitCols = (s) => s.split(',').map((x) => x.trim());
const GROUPS = [
  ['dim_', 'Nhóm danh mục (`dim_*`)'],
  ['sys_', 'Nhóm người dùng và hệ thống (`sys_*`)'],
  ['cfg_', 'Nhóm cấu hình (`cfg_*`)'],
  ['fact_', 'Nhóm dữ liệu giao dịch (`fact_*`)'],
];

function markKeys(t, colName) {
  const marks = [];
  for (const c of t.constraints) {
    if (c.kind === 'PRIMARY KEY' && splitCols(c.cols).includes(colName)) marks.push('PK');
    if (c.kind === 'UNIQUE' && splitCols(c.cols).includes(colName)) marks.push(`UQ (${c.name})`);
    if (c.kind === 'FOREIGN KEY' && splitCols(c.cols).includes(colName)) marks.push(`FK → ${c.refTable}.${c.refCols}`);
  }
  for (const ix of t.indexes) if (ix.unique && splitCols(ix.cols).includes(colName)) marks.push(`UQ lọc (${ix.name})`);
  return marks;
}

function dictionary() {
  const out = [];
  for (const [prefix, title] of GROUPS) {
    const list = tables.filter((t) => t.name.startsWith(prefix));
    out.push(`### ${title}: ${list.length} bảng`, '');
    for (const t of list) {
      out.push(`#### \`${t.name}\``, '');
      if (t.desc) out.push(`${t.desc}`, '');
      out.push('| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |', '|---|---|---|---|---|---|');
      for (const c of t.columns) {
        const keys = markKeys(t, c.name);
        if (c.identity) keys.unshift('IDENTITY');
        out.push(`| \`${c.name}\` | ${esc(c.type)} | ${c.nullable ? 'có' : 'không'} | ${esc(keys.join('; '))} | ${esc(c.def ? `\`${c.def}\`` : '')} | ${esc(c.comment)} |`);
      }
      out.push('');
      const checks = t.constraints.filter((c) => c.kind === 'CHECK');
      if (checks.length) {
        out.push('Ràng buộc CHECK:', '');
        for (const c of checks) out.push(`- \`${c.name}\`: \`${esc(c.expr)}\`${c.comment ? ` — ${esc(c.comment)}` : ''}`);
        out.push('');
      }
      const uqs = t.constraints.filter((c) => c.kind === 'UNIQUE' && splitCols(c.cols).length > 1);
      const pks = t.constraints.filter((c) => c.kind === 'PRIMARY KEY' && splitCols(c.cols).length > 1);
      if (pks.length || uqs.length) {
        out.push('Khóa gộp:', '');
        for (const c of [...pks, ...uqs]) out.push(`- \`${c.name}\` (${c.kind}): ${c.cols}`);
        out.push('');
      }
      const fks = t.constraints.filter((c) => c.kind === 'FOREIGN KEY');
      if (fks.length) {
        out.push('Khóa ngoại:', '');
        for (const c of fks) out.push(`- \`${c.name}\`: (${c.cols}) → \`${c.refTable}\`(${c.refCols})${c.action ? ` ${c.action}` : ''}`);
        out.push('');
      }
      if (t.indexes.length) {
        out.push('Chỉ mục:', '');
        for (const ix of t.indexes) out.push(`- \`${ix.name}\`${ix.unique ? ' (UNIQUE)' : ''}: (${ix.cols})${ix.rest ? ` ${esc(ix.rest)}` : ''}`);
        out.push('');
      }
    }
  }
  return out.join('\n').trimEnd();
}

function erd() {
  const rel = new Set();
  const names = new Set(tables.map((t) => t.name));
  for (const t of tables) {
    for (const c of t.constraints.filter((x) => x.kind === 'FOREIGN KEY')) {
      if (!names.has(c.refTable)) continue;
      // Khóa ngoại cũng là PK/UQ duy nhất của bảng con thì quan hệ 1-1 (hoặc 0..1); còn lại 1-nhiều.
      rel.add(`    ${c.refTable} ||--o{ ${t.name} : "${c.name}"`);
    }
  }
  return ['```mermaid', 'erDiagram', ...[...rel].sort(), '```'].join('\n');
}

// ---------- Stored procedure ----------

function walk(dir) {
  const res = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) res.push(...walk(p));
    else if (p.endsWith('.sql')) res.push(p);
  }
  return res;
}

function headerDescription(file) {
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
  for (const l of text.slice(0, 12)) {
    const m = /^--\s+(?:dbo\.)?(\w+)\s+[—-]\s+(.*)$/.exec(l);
    if (m) return m[2].trim();
  }
  return '';
}

const procFiles = walk(PROC_DIR).sort();
const procs = procFiles.filter((f) => /usp_\w+\.sql$/.test(f));
const types = procFiles.filter((f) => f.includes(`${sep}_types${sep}`));
const byModule = new Map();
for (const f of procs) {
  const mod = relative(PROC_DIR, f).split(sep)[0];
  if (!byModule.has(mod)) byModule.set(mod, []);
  byModule.get(mod).push(f);
}

function shorten(s) {
  // Một dòng gọn: lấy câu đầu (đến ". " hoặc " (" đầu tiên quá 60 ký tự), tối đa ~170 ký tự.
  let t = s.replace(/\s+/g, ' ').trim();
  const dot = t.search(/\.\s/);
  if (dot > 30) t = t.slice(0, dot + 1);
  return t.length > 170 ? `${t.slice(0, 167).trimEnd()}…` : t;
}

function procedureList() {
  const out = [];
  out.push(`Tổng: **${procs.length}** stored procedure \`usp_*\` ở **${byModule.size}** thư mục module, cộng **${types.length}** kiểu bảng (table-valued parameter) ở \`_types/\`.`, '');
  for (const [mod, files] of [...byModule].sort((a, b) => a[0].localeCompare(b[0]))) {
    out.push(`#### \`${mod}/\` (${files.length})`, '', '| Procedure | Mô tả (dòng đầu chú thích trong file) |', '|---|---|');
    for (const f of files) {
      const name = f.split(sep).pop().replace(/\.sql$/, '');
      out.push(`| \`${name}\` | ${esc(shorten(headerDescription(f)))} |`);
    }
    out.push('');
  }
  out.push('#### `_types/` (kiểu bảng dùng làm tham số bảng)', '', '| Kiểu | Mô tả |', '|---|---|');
  for (const f of types) {
    const name = f.split(sep).pop().replace(/\.sql$/, '');
    const text = readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
    const m = text.slice(0, 6).map((l) => /^--\s+dbo\.(\w+)\s+[—-]\s+(.*)$/.exec(l)).find(Boolean);
    out.push(`| \`dbo.${name}\` | ${esc(shorten(m ? m[2] : ''))} |`);
  }
  return out.join('\n').trimEnd();
}

function stats() {
  const fk = tables.reduce((n, t) => n + t.constraints.filter((c) => c.kind === 'FOREIGN KEY').length, 0);
  const ck = tables.reduce((n, t) => n + t.constraints.filter((c) => c.kind === 'CHECK').length, 0);
  const uq = tables.reduce((n, t) => n + t.constraints.filter((c) => c.kind === 'UNIQUE').length, 0) + indexes.filter((i) => i.unique).length;
  const cols = tables.reduce((n, t) => n + t.columns.length, 0);
  const g = (p) => tables.filter((t) => t.name.startsWith(p)).length;
  return [
    `Số liệu đếm tự động từ \`database/schema/PremixTrack_V3_Schema.sql\` và \`database/procedures/\`:`,
    '',
    '| Mục | Số lượng |',
    '|---|---|',
    `| Bảng | ${tables.length} (dim ${g('dim_')}, sys ${g('sys_')}, cfg ${g('cfg_')}, fact ${g('fact_')}) |`,
    `| Cột | ${cols} |`,
    `| Khóa ngoại | ${fk} |`,
    `| Ràng buộc CHECK | ${ck} |`,
    `| Khóa duy nhất (UNIQUE constraint + chỉ mục unique) | ${uq} |`,
    `| Chỉ mục (CREATE INDEX) | ${indexes.length} |`,
    `| Stored procedure \`usp_*\` | ${procs.length} |`,
    `| Kiểu bảng (TVP) | ${types.length} |`,
  ].join('\n');
}

// ---------- Ghi vào docs ----------

const blocks = { thong_ke: stats(), erd: erd(), dictionary: dictionary(), procedures: procedureList() };
const tag = { thong_ke: 'thong-ke', erd: 'erd', dictionary: 'dictionary', procedures: 'procedures' };
// Chuẩn hóa xuống dòng: file docs có thể là CRLF (Windows, core.autocrlf) hoặc LF. So sánh và sinh trên LF, ghi lại đúng kiểu gốc.
const raw = readFileSync(DOC, 'utf8');
const EOL = raw.includes('\r\n') ? '\r\n' : '\n';
let doc = raw.replace(/\r\n/g, '\n');
const before = doc;
for (const [key, body] of Object.entries(blocks)) {
  const re = new RegExp(`(<!-- BEGIN:${tag[key]} -->)[\\s\\S]*?(<!-- END:${tag[key]} -->)`);
  if (!re.test(doc)) throw new Error(`Thiếu cặp thẻ BEGIN/END:${tag[key]} trong ${DOC}`);
  doc = doc.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
}
if (CHECK_ONLY) {
  if (doc !== before) {
    console.error('docs/THIET-KE-CSDL.md đã lệch schema hoặc SP: chạy lại node database/scripts/gen-data-dictionary.mjs');
    process.exit(1);
  }
  console.log('docs/THIET-KE-CSDL.md khớp schema và SP.');
} else {
  writeFileSync(DOC, EOL === '\n' ? doc : doc.replace(/\n/g, EOL), 'utf8');
  console.log(`Đã ghi ${relative(ROOT, DOC)}: ${tables.length} bảng, ${procs.length} SP, ${types.length} kiểu bảng.`);
}
