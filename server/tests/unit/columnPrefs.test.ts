// Chọn cột hiện/ẩn và thứ tự cột của bảng (AC-POS-01.6; chủ dự án yêu cầu 06/11/2026, Q-064). client/src/ui/columns/columnPrefs.ts là hàm thuần
// nhận "kho lưu" làm tham số. Kiểm bằng trình duyệt thật (kéo-thả, popover, 375px, sáng/tối): xem mô tả PR.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// File nằm ở client/, ngoài rootDir của server: nạp lúc chạy, kiểu khai lại ngắn gọn bên dưới.
interface Spec {
  key: string;
  pin?: number;
  locked?: boolean;
  minor?: boolean;
  defaultHidden?: boolean;
  dynamic?: boolean;
}
interface Prefs {
  order: string[];
  hidden: string[];
}
interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
interface Mod {
  COLUMNS_KEY_PREFIX: string;
  storageKey(userId: number | null, tableId: string): string;
  defaultPrefs(specs: Spec[]): Prefs;
  sanitizePrefs(raw: unknown, specs: Spec[]): Prefs;
  applyPrefs<C extends Spec>(columns: C[], prefs: Prefs): C[];
  visibleCount(specs: Spec[], prefs: Prefs): number;
  setVisible(prefs: Prefs, specs: Spec[], key: string, visible: boolean): Prefs;
  moveColumn(prefs: Prefs, specs: Spec[], key: string, delta: -1 | 1): Prefs;
  dropColumn(prefs: Prefs, specs: Spec[], from: string, to: string): Prefs;
  presetPrefs(prefs: Prefs, specs: Spec[], preset: 'full' | 'compact'): Prefs;
  isCustomized(prefs: Prefs, specs: Spec[]): boolean;
  activePreset(prefs: Prefs, specs: Spec[]): 'full' | 'compact' | null;
  defaultCompact(specs: Spec[]): string[];
  compactKeysOf(prefs: Prefs, specs: Spec[]): string[];
  hasCustomCompact(prefs: Prefs, specs: Spec[]): boolean;
  inCompact(prefs: Prefs, specs: Spec[], key: string): boolean;
  setInCompact(prefs: Prefs, specs: Spec[], key: string, on: boolean): Prefs;
  saveVisibleAsCompact(prefs: Prefs, specs: Spec[]): Prefs;
  resetCompact(prefs: Prefs, specs: Spec[]): Prefs;
  readPrefs(store: Store | null, key: string, specs: Spec[]): Prefs;
  writePrefs(store: Store | null, key: string, prefs: Prefs): boolean;
  clearPrefs(store: Store | null, key: string): boolean;
}
const modulePath = path.resolve(__dirname, '../../../client/src/ui/columns/columnPrefs.ts');
const m = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as Mod;

// Giống bảng Vị thế: Nhà máy, Mã NL cố định; Mức khóa; vài cột phụ.
const SPECS: Spec[] = [
  { key: 'factory', pin: 72 },
  { key: 'material', pin: 112 },
  { key: 'name' },
  { key: 'level', locked: true },
  { key: 'doi' },
  { key: 'soh', minor: true },
  { key: 'blocked', minor: true },
  { key: 'flags' },
];

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store: Store = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
  return { store, data };
}
const throwing: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};
const keysOf = (cols: Spec[]) => cols.map((c) => c.key);

describe('AC-POS-01.6: mặc định và áp dụng thứ tự, ẩn cột', () => {
  it('mặc định = đủ cột đúng thứ tự khai báo, cột cố định không nằm trong thứ tự', () => {
    const d = m.defaultPrefs(SPECS);
    expect(d).toEqual({ order: ['name', 'level', 'doi', 'soh', 'blocked', 'flags'], hidden: [] });
    expect(keysOf(m.applyPrefs(SPECS, d))).toEqual(SPECS.map((c) => c.key));
    expect(m.isCustomized(d, SPECS)).toBe(false);
  });

  it('ẩn cột và đổi thứ tự → bảng vẽ đúng danh sách; cột cố định luôn ở đầu', () => {
    const p = { order: ['flags', 'doi', 'name', 'level', 'soh', 'blocked'], hidden: ['soh', 'name'] };
    expect(keysOf(m.applyPrefs(SPECS, p))).toEqual(['factory', 'material', 'flags', 'doi', 'level', 'blocked']);
    expect(m.visibleCount(SPECS, p)).toBe(6);
    expect(m.isCustomized(p, SPECS)).toBe(true);
  });

  it('cột cố định và cột khóa không ẩn được dù lựa chọn lưu có ghi; lựa chọn ngoài danh sách bị bỏ', () => {
    const p = m.sanitizePrefs({ order: ['level', 'factory', 'ghost'], hidden: ['factory', 'material', 'level', 'ghost', 'doi'] }, SPECS);
    expect(p.hidden).toEqual(['doi']);
    expect(p.order).toEqual(['level', 'name', 'doi', 'soh', 'blocked', 'flags']); // factory (cố định) và ghost bị bỏ; cột thiếu thêm cuối
  });

  it('cột mới (chưa có trong lựa chọn đã lưu) hiện và nằm cuối; cột đã xóa khỏi bảng bị bỏ', () => {
    const saved = { order: ['doi', 'removed', 'name'], hidden: ['removed'] };
    const p = m.sanitizePrefs(saved, SPECS);
    expect(p.order).toEqual(['doi', 'name', 'level', 'soh', 'blocked', 'flags']);
    expect(p.hidden).toEqual([]);
  });

  it('rác (không phải đối tượng, mảng lẫn kiểu) → mặc định; trùng mã chỉ giữ một', () => {
    for (const bad of [null, undefined, 5, 'x', [], { order: 'name', hidden: 3 }]) expect(m.sanitizePrefs(bad, SPECS)).toEqual(m.defaultPrefs(SPECS));
    expect(m.sanitizePrefs({ order: ['doi', 'doi', 'name'], hidden: ['soh', 'soh'] }, SPECS)).toEqual({ order: ['doi', 'name', 'level', 'soh', 'blocked', 'flags'], hidden: ['soh'] });
  });

  it('luôn còn ít nhất một cột hiện: bảng toàn cột thường, ẩn hết → quay về hiện hết; tắt cột cuối bị từ chối', () => {
    const plain: Spec[] = [{ key: 'a' }, { key: 'b' }];
    expect(m.sanitizePrefs({ order: ['a', 'b'], hidden: ['a', 'b'] }, plain).hidden).toEqual([]);
    let p = m.setVisible(m.defaultPrefs(plain), plain, 'a', false);
    expect(p.hidden).toEqual(['a']);
    p = m.setVisible(p, plain, 'b', false); // b là cột hiện cuối cùng
    expect(p.hidden).toEqual(['a']);
    expect(m.setVisible(p, plain, 'a', true).hidden).toEqual([]);
  });

  it('setVisible không đụng cột cố định, cột khóa, mã lạ', () => {
    const d = m.defaultPrefs(SPECS);
    for (const k of ['factory', 'material', 'level', 'ghost']) expect(m.setVisible(d, SPECS, k, false), k).toEqual(d);
  });
});

describe('AC-POS-01.6: đổi thứ tự (nút ↑ ↓ và kéo-thả)', () => {
  const d = () => m.defaultPrefs(SPECS);

  it('moveColumn đổi chỗ với cột kề; ra ngoài biên thì đứng yên', () => {
    expect(m.moveColumn(d(), SPECS, 'doi', -1).order).toEqual(['name', 'doi', 'level', 'soh', 'blocked', 'flags']);
    expect(m.moveColumn(d(), SPECS, 'doi', 1).order).toEqual(['name', 'level', 'soh', 'doi', 'blocked', 'flags']);
    expect(m.moveColumn(d(), SPECS, 'name', -1)).toEqual(d());
    expect(m.moveColumn(d(), SPECS, 'flags', 1)).toEqual(d());
    expect(m.moveColumn(d(), SPECS, 'factory', 1)).toEqual(d()); // cột cố định không đổi chỗ
  });

  it('dropColumn đưa cột tới vị trí của cột đích, các cột giữa dồn lại (kéo xuống và kéo lên)', () => {
    expect(m.dropColumn(d(), SPECS, 'name', 'soh').order).toEqual(['level', 'doi', 'soh', 'name', 'blocked', 'flags']);
    expect(m.dropColumn(d(), SPECS, 'flags', 'level').order).toEqual(['name', 'flags', 'level', 'doi', 'soh', 'blocked']);
    expect(m.dropColumn(d(), SPECS, 'doi', 'doi')).toEqual(d());
    expect(m.dropColumn(d(), SPECS, 'ghost', 'doi')).toEqual(d());
  });

  it('đổi thứ tự không làm mất trạng thái ẩn', () => {
    const p = m.setVisible(d(), SPECS, 'soh', false);
    expect(m.moveColumn(p, SPECS, 'soh', -1).hidden).toEqual(['soh']);
  });
});

describe('AC-POS-01.6: bộ cột gợi sẵn và đặt lại', () => {
  it('Gọn ẩn các cột phụ (minor), giữ thứ tự hiện tại; Đầy đủ hiện hết, giữ thứ tự', () => {
    const custom = m.moveColumn(m.defaultPrefs(SPECS), SPECS, 'flags', -1);
    const compact = m.presetPrefs(custom, SPECS, 'compact');
    expect(compact.hidden).toEqual(['soh', 'blocked']);
    expect(compact.order).toEqual(custom.order);
    expect(m.activePreset(compact, SPECS)).toBe('compact');
    const full = m.presetPrefs(compact, SPECS, 'full');
    expect(full.hidden).toEqual([]);
    expect(m.activePreset(full, SPECS)).toBe('full');
    expect(m.activePreset(m.setVisible(m.defaultPrefs(SPECS), SPECS, 'doi', false), SPECS)).toBeNull(); // tự chỉnh
  });
});

describe('AC-POS-01.6: lưu theo người dùng và bảng ở localStorage (bọc try/catch)', () => {
  it('khóa kèm số người dùng và mã bảng, cùng một họ khóa; người khác, bảng khác không đụng nhau', () => {
    expect(m.storageKey(7, 'position')).toBe(`${m.COLUMNS_KEY_PREFIX}:u7:position`);
    expect(m.storageKey(8, 'position')).not.toBe(m.storageKey(7, 'position'));
    expect(m.storageKey(7, 'purchase-suggestions')).not.toBe(m.storageKey(7, 'position'));
    expect(m.storageKey(null, 'position')).toBe(`${m.COLUMNS_KEY_PREFIX}:u0:position`);
    expect(m.COLUMNS_KEY_PREFIX).toBe('premixtrack_cols');
  });

  it('ghi rồi đọc lại đúng lựa chọn; hai người dùng giữ lựa chọn riêng', () => {
    const { store } = memoryStore();
    const a = { order: ['flags', 'doi', 'name', 'level', 'soh', 'blocked'], hidden: ['soh'] };
    expect(m.writePrefs(store, m.storageKey(1, 'position'), a)).toBe(true);
    expect(m.readPrefs(store, m.storageKey(1, 'position'), SPECS)).toEqual(a);
    expect(m.readPrefs(store, m.storageKey(2, 'position'), SPECS)).toEqual(m.defaultPrefs(SPECS));
  });

  it('chưa lưu, không có kho, JSON hỏng, bản lạ, kiểu lạ → mặc định', () => {
    const k = m.storageKey(1, 'position');
    const d = m.defaultPrefs(SPECS);
    expect(m.readPrefs(memoryStore().store, k, SPECS)).toEqual(d);
    expect(m.readPrefs(null, k, SPECS)).toEqual(d);
    for (const raw of ['{khong-phai-json', 'null', '"x"', '[]', '{"v":99,"order":["doi"],"hidden":["soh"]}', '{"order":["doi"]}']) {
      expect(m.readPrefs(memoryStore({ [k]: raw }).store, k, SPECS), raw).toEqual(d);
    }
  });

  it('đọc lựa chọn cũ khi bảng đã đổi cột: cột lạ bị bỏ, cột mới thêm cuối và hiện', () => {
    const k = m.storageKey(1, 'position');
    const saved = JSON.stringify({ v: 2, order: ['doi', 'cu-da-xoa', 'name'], hidden: ['cu-da-xoa', 'soh'] });
    expect(m.readPrefs(memoryStore({ [k]: saved }).store, k, SPECS)).toEqual({ order: ['doi', 'name', 'level', 'soh', 'blocked', 'flags'], hidden: ['soh'] });
  });

  it('kho ném lỗi (cửa sổ riêng tư, bị chặn): đọc → mặc định, ghi/xóa → false, không ném', () => {
    const k = m.storageKey(1, 'position');
    expect(m.readPrefs(throwing, k, SPECS)).toEqual(m.defaultPrefs(SPECS));
    expect(m.writePrefs(throwing, k, m.defaultPrefs(SPECS))).toBe(false);
    expect(m.clearPrefs(throwing, k)).toBe(false);
    expect(m.writePrefs(null, k, m.defaultPrefs(SPECS))).toBe(false);
    expect(m.clearPrefs(null, k)).toBe(false);
  });

  it('đặt lại xóa mục đã lưu; lần đọc sau là mặc định', () => {
    const { store, data } = memoryStore();
    const k = m.storageKey(1, 'position');
    m.writePrefs(store, k, { order: ['flags'], hidden: ['soh'] });
    expect(data.size).toBe(1);
    expect(m.clearPrefs(store, k)).toBe(true);
    expect(data.size).toBe(0);
    expect(m.readPrefs(store, k, SPECS)).toEqual(m.defaultPrefs(SPECS));
  });

  it('giá trị lưu chỉ gồm phiên bản, thứ tự mã cột, mã cột ẩn (không có tên đăng nhập hay dữ liệu bảng)', () => {
    const { store, data } = memoryStore();
    m.writePrefs(store, m.storageKey(1, 'position'), m.defaultPrefs(SPECS));
    const value = JSON.parse([...data.values()][0]);
    expect(Object.keys(value).sort()).toEqual(['hidden', 'order', 'v']);
  });
});

// AC-POS-01.17: cột tham khảo tắt mặc định (defaultHidden): cột mới không tự hiện với người đã lưu cấu hình cũ.
describe('AC-POS-01.17: cột defaultHidden', () => {
  const WITH_REF: Spec[] = [...SPECS.slice(0, 7), { key: 'mtd', defaultHidden: true }, { key: 'forecast', defaultHidden: true }, SPECS[7]];

  it('mặc định: ẩn cột defaultHidden, hiện các cột còn lại; cột cố định và cột khóa không bao giờ bị ẩn', () => {
    expect(m.defaultPrefs(WITH_REF).hidden).toEqual(['mtd', 'forecast']);
    expect(m.defaultPrefs([...WITH_REF, { key: 'pinnedRef', pin: 10, defaultHidden: true }, { key: 'lockedRef', locked: true, defaultHidden: true }]).hidden).toEqual(['mtd', 'forecast']);
    expect(m.applyPrefs(WITH_REF, m.defaultPrefs(WITH_REF)).map((c) => c.key)).not.toContain('mtd');
  });

  it('cấu hình đã lưu trước khi có cột mới: cột mới vào cuối thứ tự nhưng ẨN, các cột cũ giữ nguyên', () => {
    const old = { order: ['name', 'level', 'doi', 'soh', 'blocked', 'flags'], hidden: ['blocked'] };
    const p = m.sanitizePrefs(old, WITH_REF);
    expect(p.order).toEqual(['name', 'level', 'doi', 'soh', 'blocked', 'flags', 'mtd', 'forecast']);
    expect(p.hidden).toEqual(['blocked', 'mtd', 'forecast']);
    const { store } = memoryStore();
    const k = m.storageKey(1, 'position');
    m.writePrefs(store, k, old);
    expect(m.readPrefs(store, k, WITH_REF).hidden).toEqual(['blocked', 'mtd', 'forecast']);
  });

  it('người dùng đã bật cột thì lần sau vẫn bật (cột nằm trong order đã lưu); tắt lại cũng nhớ', () => {
    const { store } = memoryStore();
    const k = m.storageKey(1, 'position');
    const shown = m.setVisible(m.defaultPrefs(WITH_REF), WITH_REF, 'mtd', true);
    expect(shown.hidden).toEqual(['forecast']);
    m.writePrefs(store, k, shown);
    expect(m.readPrefs(store, k, WITH_REF).hidden).toEqual(['forecast']);
    expect(m.setVisible(shown, WITH_REF, 'mtd', false).hidden).toEqual(expect.arrayContaining(['mtd', 'forecast']));
  });

  it('bộ "Đầy đủ" bật tất cả; bộ "Gọn" ẩn cột phụ và cột defaultHidden; mặc định không tô nút bộ nào và chưa tính là đã tùy chỉnh', () => {
    const d = m.defaultPrefs(WITH_REF);
    expect(m.presetPrefs(d, WITH_REF, 'full').hidden).toEqual([]);
    expect([...m.presetPrefs(d, WITH_REF, 'compact').hidden].sort()).toEqual(['blocked', 'forecast', 'mtd', 'soh']);
    expect(m.isCustomized(d, WITH_REF)).toBe(false);
    expect(m.activePreset(d, WITH_REF)).toBeNull();
    expect(m.activePreset(m.presetPrefs(d, WITH_REF, 'full'), WITH_REF)).toBe('full');
    expect(m.isCustomized(m.presetPrefs(d, WITH_REF, 'full'), WITH_REF)).toBe(true);
  });

  it('lựa chọn rỗng/hỏng (chưa lưu) ra đúng mặc định', () => {
    expect(m.sanitizePrefs(null, WITH_REF)).toEqual(m.defaultPrefs(WITH_REF));
    expect(m.sanitizePrefs('x', WITH_REF)).toEqual(m.defaultPrefs(WITH_REF));
  });
});

// AC-POS-01.46: bộ "Gọn" tự chỉnh (chủ dự án duyệt 22/11/2026). Hàm thuần: danh sách cột Gọn nằm cùng giá trị lưu, VERSION 2.
describe('AC-POS-01.46: bộ Gọn tự chỉnh', () => {
  const d = () => m.defaultPrefs(SPECS);

  it('Gọn mặc định suy ra từ minor/defaultHidden; cột cố định, cột khóa luôn thuộc Gọn và không đổi được', () => {
    expect(m.defaultCompact(SPECS)).toEqual(['name', 'doi', 'flags']);
    expect(m.hasCustomCompact(d(), SPECS)).toBe(false);
    expect(m.inCompact(d(), SPECS, 'factory')).toBe(true);
    expect(m.inCompact(d(), SPECS, 'level')).toBe(true);
    expect(m.inCompact(d(), SPECS, 'soh')).toBe(false);
    expect(m.setInCompact(d(), SPECS, 'level', false)).toEqual(d());
    expect(m.setInCompact(d(), SPECS, 'factory', false)).toEqual(d());
    expect(m.setInCompact(d(), SPECS, 'khong-co', true)).toEqual(d());
  });

  it('ô "Gọn" thêm / bớt cột; bộ Gọn tự chỉnh làm nút Gọn ẩn đúng các cột còn lại, giữ thứ tự', () => {
    const p = m.setInCompact(d(), SPECS, 'soh', true);
    expect(m.hasCustomCompact(p, SPECS)).toBe(true);
    expect(m.inCompact(p, SPECS, 'soh')).toBe(true);
    expect([...m.presetPrefs(p, SPECS, 'compact').hidden].sort()).toEqual(['blocked']);
    expect(m.activePreset(m.presetPrefs(p, SPECS, 'compact'), SPECS)).toBe('compact');
    const q = m.setInCompact(p, SPECS, 'doi', false);
    expect([...m.presetPrefs(q, SPECS, 'compact').hidden].sort()).toEqual(['blocked', 'doi']);
    expect(m.presetPrefs(q, SPECS, 'compact').order).toEqual(q.order);
  });

  it('chọn lại đúng bộ mặc định thì không còn tính là tự chỉnh', () => {
    const p = m.setInCompact(d(), SPECS, 'soh', true);
    expect(m.hasCustomCompact(m.setInCompact(p, SPECS, 'soh', false), SPECS)).toBe(false);
  });

  it('"Lưu cột đang hiện làm Gọn" lấy các cột ẩn được đang hiện; "Gọn mặc định" bỏ bộ tự chỉnh, giữ cột đang hiện và thứ tự', () => {
    const shown = m.setVisible(m.setVisible(d(), SPECS, 'blocked', true), SPECS, 'doi', false); // hiện soh, blocked, name, flags; ẩn doi
    const saved = m.saveVisibleAsCompact(shown, SPECS);
    expect([...m.compactKeysOf(saved, SPECS)].sort()).toEqual(['blocked', 'flags', 'name', 'soh']);
    expect(m.activePreset(saved, SPECS)).toBe('compact'); // đang hiện đúng bộ Gọn tự chỉnh
    const back = m.resetCompact(saved, SPECS);
    expect(m.hasCustomCompact(back, SPECS)).toBe(false);
    expect(back.order).toEqual(saved.order);
    expect(back.hidden).toEqual(saved.hidden);
  });

  it('activePreset nhận đúng bộ Gọn tự chỉnh, không nhận bộ mặc định khi đã tự chỉnh', () => {
    const p = m.setInCompact(d(), SPECS, 'soh', true);
    const compact = m.presetPrefs(p, SPECS, 'compact');
    expect(m.activePreset(compact, SPECS)).toBe('compact');
    expect(m.activePreset({ ...p, hidden: m.presetPrefs(d(), SPECS, 'compact').hidden }, SPECS)).toBeNull();
  });

  it('lưu, đọc lại cùng khóa premixtrack_cols; bản 1 bị bỏ (đặt lại mặc định một lần); mã lạ, cột cố định trong compact bị bỏ', () => {
    const k = m.storageKey(1, 'position');
    const p = m.setInCompact(d(), SPECS, 'soh', true);
    const { store, data } = memoryStore();
    expect(m.writePrefs(store, k, p)).toBe(true);
    expect(JSON.parse(data.get(k)!)).toEqual({ v: 2, order: p.order, hidden: p.hidden, compact: p.compact });
    expect(m.readPrefs(store, k, SPECS)).toEqual(p);
    const v1 = JSON.stringify({ v: 1, order: ['doi'], hidden: ['soh'] });
    expect(m.readPrefs(memoryStore({ [k]: v1 }).store, k, SPECS)).toEqual(d());
    const dirty = m.sanitizePrefs({ ...d(), compact: ['soh', 'soh', 'level', 'factory', 'la', 5] }, SPECS);
    expect(dirty.compact).toEqual(['soh']);
    expect(m.isCustomized(p, SPECS)).toBe(true);
  });
});

// R4 Biến động dự báo (fix/r4-cot-ngay-prefs, 25/11/2026): cột ngày nạp có khóa động `date:*` không được lưu, không đổi chỗ riêng.
describe('AC-RPT-04.1 (cột động): cột ngày nạp luôn một khối cũ → mới giữa "Nhà máy" và "Biến động", lựa chọn cũ không đè', () => {
  const datesOldToNew = (dates: string[]): Spec[] => dates.map((d) => ({ key: `date:${d}`, dynamic: true }));
  const specsOf = (dates: string[]): Spec[] => [
    { key: 'material' }, { key: 'group' }, { key: 'factory' }, ...datesOldToNew(dates), { key: 'trend' }, { key: 'comparePct' }, { key: 'diffKg' },
  ];
  const KEY = 'premixtrack_cols:u85:reports-forecast-changes';
  // Lựa chọn đã lưu trên production trước bản sửa: các khóa date theo thứ tự cũ (mới → cũ) và cột "Nhóm" ẩn.
  const stored = JSON.stringify({ v: 2, order: ['material', 'group', 'factory', 'date:2026-11-06', 'date:2026-10-30', 'trend', 'comparePct', 'diffKg'], hidden: ['group'] });

  it('AC-RPT-04.1: prefs cũ có date:* xếp mới → cũ vẫn hiển thị cũ → mới; tùy chọn khác (ẩn "Nhóm") được giữ', () => {
    const specs = specsOf(['2026-10-30', '2026-11-06']); // khai báo cũ → mới
    const { store } = memoryStore({ [KEY]: stored });
    const prefs = m.readPrefs(store, KEY, specs);
    expect(prefs.order.some((k) => k.startsWith('date:'))).toBe(false);
    expect(prefs.hidden).toEqual(['group']);
    expect(keysOf(m.applyPrefs(specs, prefs))).toEqual(['material', 'factory', 'date:2026-10-30', 'date:2026-11-06', 'trend', 'comparePct', 'diffKg']);
  });

  it('AC-RPT-04.1: thêm một lần nạp mới thì cột mới nằm ngay trước "Biến động", không bị đưa về cuối sau "Chênh"', () => {
    const { store } = memoryStore({ [KEY]: stored });
    const specs = specsOf(['2026-10-30', '2026-11-06', '2026-11-13']);
    const cols = keysOf(m.applyPrefs(specs, m.readPrefs(store, KEY, specs)));
    expect(cols).toEqual(['material', 'factory', 'date:2026-10-30', 'date:2026-11-06', 'date:2026-11-13', 'trend', 'comparePct', 'diffKg']);
  });

  it('AC-RPT-04.1: cột động không lưu, không ẩn, không kéo: ghi rồi đọc lại không có date:*; setVisible, moveColumn, dropColumn không đụng', () => {
    const specs = specsOf(['2026-10-30', '2026-11-06']);
    const p = m.defaultPrefs(specs);
    expect(p.order).toEqual(['material', 'group', 'factory', 'trend', 'comparePct', 'diffKg']);
    expect(m.setVisible(p, specs, 'date:2026-11-06', false)).toEqual(p);
    expect(m.moveColumn(p, specs, 'date:2026-11-06', -1)).toEqual(p);
    expect(m.dropColumn(p, specs, 'date:2026-11-06', 'material')).toEqual(p);
    const { store, data } = memoryStore();
    m.writePrefs(store, KEY, m.sanitizePrefs({ ...p, hidden: ['date:2026-11-06', 'trend'] }, specs));
    expect(data.get(KEY)).not.toContain('date:');
  });

  it('AC-RPT-04.1: người dùng vẫn đổi thứ tự, ẩn cột tĩnh được; khối ngày đứng ngay trước cột tĩnh khai báo sau nó (hoặc cuối bảng khi cột đó ẩn)', () => {
    const specs = specsOf(['2026-10-30', '2026-11-06']);
    const moved = m.moveColumn(m.defaultPrefs(specs), specs, 'trend', -1); // Biến động lên trước Nhà máy
    expect(keysOf(m.applyPrefs(specs, moved))).toEqual(['material', 'group', 'date:2026-10-30', 'date:2026-11-06', 'trend', 'factory', 'comparePct', 'diffKg']);
    const hiddenTrend = m.setVisible(m.defaultPrefs(specs), specs, 'trend', false);
    expect(keysOf(m.applyPrefs(specs, hiddenTrend))).toEqual(['material', 'group', 'factory', 'comparePct', 'diffKg', 'date:2026-10-30', 'date:2026-11-06']);
  });

  it('bảng không có cột động (Vị thế…) không đổi: kết quả applyPrefs giống trước', () => {
    expect(keysOf(m.applyPrefs(SPECS, m.defaultPrefs(SPECS)))).toEqual(['factory', 'material', 'name', 'level', 'doi', 'soh', 'blocked', 'flags']);
  });
});
