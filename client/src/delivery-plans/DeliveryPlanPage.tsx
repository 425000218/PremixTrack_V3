// Màn hình "Kế hoạch giao" (F07, US-SUP-06, US-LOC-01, US-VIE-03; UF-03): lưới tuần Thứ 2 → CN theo từng dòng (NM, NL, NCC, PO, ghi chú),
// nhập TẤN (tối đa 3 số lẻ), kèm đã nhận theo ngày nhận thực tế và còn thiếu (BR-26b). Xem: delivery-plan.view; sửa, thêm dòng, Lưu: delivery-plan.edit.
// Lưới KHÔNG phân trang (Q-023, chủ dự án chốt 27/10/2026): nút Lưu gửi CẢ lưới của phạm vi lưu trong một transaction. Lọc NCC và tìm chỉ để xem
// (lưới lọc không đủ dòng của phạm vi lưu) nên khi đang lọc hai ô này lưới ở chế độ chỉ xem. Mọi luật (BR-26, BR-26a, BR-26c, BR-26d, 409) do server kiểm.
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listCatalog, listFactoryOptions, type Factory, type Material, type Supplier } from '../catalog/catalogApi';
import { formatDate } from '../transfers/TransferListPage';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { AddLineDialog, type NewLine } from './AddLineDialog';
import { getWeek, saveWeek, type PlanLine, type PlanWarning, type PlanWeek, type SaveLine } from './deliveryPlanApi';

const TONS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const CELL_FIELD = /^lines\[(\d+)\]\.planned\[(\d+)\]$/;

interface DraftLine extends NewLine {
  key: string;
  /** Ô nhập, chuỗi tấn; '' = ô trống. */
  cells: string[];
  received: number[];
  /** null = dòng mới chưa lưu. */
  short: number[] | null;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const mondayOf = (iso: string) => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));

let keySeed = 0;
const nextKey = () => `n${++keySeed}`;

function fromServer(line: PlanLine, i: number): DraftLine {
  return {
    key: `s${i}`,
    factoryId: line.factoryId,
    factoryCode: line.factoryCode,
    materialId: line.materialId,
    materialCode: line.materialCode,
    materialName: line.materialName,
    supplierId: line.supplierId,
    supplierCode: line.supplierCode,
    supplierName: line.supplierName,
    poNumber: line.poNumber,
    note: line.note,
    cells: line.planned.map((v) => (v === null ? '' : String(v))),
    received: line.received,
    short: line.short,
  };
}

const snapshot = (lines: DraftLine[]) => JSON.stringify(lines.map((l) => [l.key, l.cells]));

/** Số tấn người dùng gõ: '' → null (ô trống); dấu phẩy thập phân chấp nhận; không phải số → NaN (chặn trước khi gửi). */
function parseCell(text: string): number | null {
  const t = text.trim().replace(',', '.');
  return t === '' ? null : Number(t);
}

export function DeliveryPlanPage() {
  const { user } = useAuth();
  const canEdit = can(user, 'delivery-plan.edit');
  const [weekRequest, setWeekRequest] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [week, setWeek] = useState<PlanWeek | null>(null);
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [baseline, setBaseline] = useState('[]');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);
  const [cellErrors, setCellErrors] = useState<Set<string>>(new Set());
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<PlanWarning[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalog('/materials', 'pageSize=all&sort=materialCode').then((r) => setMaterials(r.data)).catch(() => setMaterials([]));
    listCatalog('/suppliers', 'pageSize=all&sort=supplierName').then((r) => setSuppliers(r.data)).catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    getWeek({ weekStart: weekRequest || undefined, factoryId, materialId, supplierId, search }, controller.signal)
      .then((data) => {
        const lines = data.lines.map(fromServer);
        setWeek(data);
        setDraft(lines);
        setBaseline(snapshot(lines));
        setSaveErrors([]);
        setCellErrors(new Set());
        setConflict(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setLoadError(err instanceof ApiError ? err.message : 'Không tải được kế hoạch giao');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [weekRequest, factoryId, materialId, supplierId, search, reloadKey]);

  const dirty = useMemo(() => snapshot(draft) !== baseline, [draft, baseline]);
  const filteredView = supplierId !== '' || search !== '';
  const editable = canEdit && !filteredView && !loadError && week !== null;
  const weekStart = week?.weekStart ?? weekRequest;

  /** Đổi tuần hoặc bộ lọc khi còn thay đổi chưa lưu: hỏi trước (mất bản nháp). */
  function guard(change: () => void) {
    if (dirty && !window.confirm('Có thay đổi chưa lưu. Bỏ thay đổi và tiếp tục?')) return;
    change();
  }

  function setCell(key: string, day: number, value: string) {
    setDraft((rows) => rows.map((r) => (r.key === key ? { ...r, cells: r.cells.map((c, d) => (d === day ? value : c)) } : r)));
    setCellErrors((s) => {
      const next = new Set(s);
      next.delete(`${key}:${day}`);
      return next;
    });
  }

  async function save() {
    if (!week) return;
    setNotice(null);
    setWarnings([]);
    setSaveErrors([]);
    setConflict(false);
    const local = new Set<string>();
    const sent: { draft: DraftLine; line: SaveLine }[] = [];
    for (const d of draft) {
      const planned = d.cells.map(parseCell);
      planned.forEach((v, i) => {
        if (v !== null && Number.isNaN(v)) local.add(`${d.key}:${i}`);
      });
      // Dòng không còn ô nào có lượng = người dùng đã xóa hết; không gửi (server xóa dòng cũ không còn trong lưới).
      if (planned.every((v) => v === null)) continue;
      sent.push({ draft: d, line: { factoryId: d.factoryId, materialId: d.materialId, supplierId: d.supplierId, poNumber: d.poNumber, note: d.note, planned } });
    }
    if (local.size > 0) {
      setCellErrors(local);
      setSaveErrors(['Ô nhập phải là số tấn, tối đa 3 số lẻ']);
      return;
    }
    setSaving(true);
    try {
      const result = await saveWeek({
        weekStart: week.weekStart,
        factoryId: factoryId ? Number(factoryId) : undefined,
        materialId: materialId ? Number(materialId) : undefined,
        lines: sent.map((s) => s.line),
        lastUpdatedAt: week.lastUpdatedAt,
      });
      setNotice(result.changedCells > 0 ? `Đã lưu kế hoạch giao (${result.changedCells} ô thay đổi)` : 'Không có thay đổi để lưu');
      setWarnings(result.warnings);
      setReloadKey((k) => k + 1);
    } catch (err) {
      if (!(err instanceof ApiError)) return setSaveErrors(['Không lưu được kế hoạch giao']);
      if (err.status === 401) return;
      if (err.status === 409 && err.details.length === 0) setConflict(true);
      const cells = new Set<string>();
      const messages: string[] = [];
      for (const d of err.details) {
        const m = d.field ? CELL_FIELD.exec(d.field) : null;
        const target = m ? sent[Number(m[1])]?.draft : undefined;
        if (m && target) cells.add(`${target.key}:${Number(m[2])}`);
        const where = target ? `${target.factoryCode} · ${target.materialCode}${m ? ` · ${DAY_LABELS[Number(m[2])]}` : ''}` : '';
        messages.push(where ? `${where}: ${d.message}` : d.message);
      }
      setCellErrors(cells);
      setSaveErrors([err.message, ...messages.filter((m) => m !== err.message)]);
    } finally {
      setSaving(false);
    }
  }

  function addLine(line: NewLine) {
    setAdding(false);
    setDraft((rows) => [...rows, { ...line, key: nextKey(), cells: Array(7).fill(''), received: Array(7).fill(0), short: null }]);
  }

  const selectClass = `${INPUT} w-auto`;
  const days = week?.days ?? [];
  const empty = !loading && !loadError && draft.length === 0;

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Kế hoạch giao</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Lưới tuần Thứ 2 → Chủ nhật, nhập tấn (tối đa 3 số lẻ). Đã nhận tính theo ngày nhận thực tế; còn thiếu = kế hoạch − đã nhận.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} disabled={!editable} onClick={() => setAdding(true)}>
              Thêm dòng
            </button>
            <button type="button" className={BUTTON_PRIMARY} disabled={!editable || !dirty || saving} onClick={() => void save()}>
              {saving ? 'Đang lưu…' : 'Lưu kế hoạch'}
            </button>
          </div>
        )}
      </header>

      <div className={`${CARD} flex flex-wrap items-end gap-3 p-4`}>
        <div className="flex items-end gap-1">
          <button type="button" className={BUTTON} aria-label="Tuần trước" disabled={!week} onClick={() => guard(() => setWeekRequest(addDays(week!.weekStart, -7)))}>
            ‹
          </button>
          <label className="flex flex-col gap-1 text-sm">
            Tuần bắt đầu (Thứ 2)
            <input
              type="date"
              className={selectClass}
              value={weekStart}
              onChange={(e) => e.target.value && guard(() => setWeekRequest(mondayOf(e.target.value)))}
            />
          </label>
          <button type="button" className={BUTTON} aria-label="Tuần sau" disabled={!week} onClick={() => guard(() => setWeekRequest(addDays(week!.weekStart, 7)))}>
            ›
          </button>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          Nhà máy
          <select className={selectClass} value={factoryId} onChange={(e) => guard(() => setFactoryId(e.target.value))}>
            <option value="">Tất cả</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nguyên liệu
          <select className={selectClass} value={materialId} onChange={(e) => guard(() => setMaterialId(e.target.value))}>
            <option value="">Tất cả</option>
            {materials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.materialCode}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nhà cung cấp
          <select className={selectClass} value={supplierId} onChange={(e) => guard(() => setSupplierId(e.target.value))}>
            <option value="">Tất cả</option>
            {suppliers.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.supplierCode}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
          Tìm
          <input
            className={INPUT}
            type="search"
            placeholder="Mã, tên, số PO, ghi chú"
            value={searchInput}
            disabled={dirty}
            title={dirty ? 'Lưu hoặc tải lại lưới trước khi tìm' : undefined}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </label>
      </div>

      {filteredView && canEdit && (
        <p role="status" className={ALERT_WARN}>
          Đang lọc theo nhà cung cấp hoặc từ khóa nên lưới chỉ để xem. Bỏ hai bộ lọc này để sửa và lưu.
        </p>
      )}
      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice}
        </div>
      )}
      {warnings.length > 0 && (
        <div role="status" className={ALERT_WARN}>
          <p className="font-semibold">Vượt PO còn lại (đã lưu, chỉ cảnh báo):</p>
          <ul className="list-disc pl-5">
            {warnings.map((w) => (
              <li key={`${w.factoryCode}|${w.materialCode}|${w.poNumber}`}>
                {w.factoryCode} · {w.materialCode} · PO {w.poNumber}: kế hoạch sau ngày chốt {formatDate(w.snapshotDate)} là {TONS.format(w.plannedAfter)} tấn, PO còn lại {TONS.format(w.remaining)} tấn
              </li>
            ))}
          </ul>
        </div>
      )}
      {saveErrors.length > 0 && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-start justify-between gap-2`}>
          <ul className="list-disc pl-5">
            {saveErrors.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          {conflict && (
            <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
              Tải lại lưới
            </button>
          )}
        </div>
      )}
      {loadError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{loadError}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}

      <div className={`${CARD} overflow-x-auto`} aria-busy={loading}>
        {loading && <p className="p-4 text-sm text-slate-500">Đang tải…</p>}
        {!loading && empty && (
          <p className="p-4 text-sm text-slate-500">
            {filteredView || factoryId || materialId ? 'Không có dòng kế hoạch nào khớp bộ lọc' : 'Tuần này chưa có kế hoạch giao'}
            {editable ? '. Bấm "Thêm dòng" để lập kế hoạch.' : '.'}
          </p>
        )}
        {!loading && !loadError && draft.length > 0 && (
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-50 text-left dark:bg-slate-800/50">
              <tr>
                <th className="px-3 py-2 font-semibold">Nhà máy · Nguyên liệu</th>
                <th className="px-3 py-2 font-semibold">NCC · PO · Ghi chú</th>
                {days.map((d, i) => (
                  <th key={d} className="px-2 py-2 text-right font-semibold">
                    {DAY_LABELS[i]}
                    <span className="block text-xs font-normal text-slate-500">{formatDate(d).slice(0, 5)}</span>
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-semibold">Tổng (tấn)</th>
                {editable && <th className="px-2 py-2" />}
              </tr>
            </thead>
            <tbody>
              {draft.map((l) => {
                const plannedTotal = l.cells.reduce((s, c) => s + (Number(c.trim().replace(',', '.')) || 0), 0);
                const receivedTotal = l.received.reduce((s, v) => s + v, 0);
                return (
                  <PlanRows
                    key={l.key}
                    line={l}
                    editable={editable}
                    dirty={dirty}
                    cellErrors={cellErrors}
                    plannedTotal={plannedTotal}
                    receivedTotal={receivedTotal}
                    onCell={setCell}
                    onRemove={() => setDraft((rows) => rows.filter((r) => r.key !== l.key))}
                  />
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {adding && <AddLineDialog defaultFactoryId={factoryId} onClose={() => setAdding(false)} onAdd={addLine} />}
    </section>
  );
}

function PlanRows({
  line,
  editable,
  dirty,
  cellErrors,
  plannedTotal,
  receivedTotal,
  onCell,
  onRemove,
}: {
  line: DraftLine;
  editable: boolean;
  dirty: boolean;
  cellErrors: Set<string>;
  plannedTotal: number;
  receivedTotal: number;
  onCell(key: string, day: number, value: string): void;
  onRemove(): void;
}) {
  const muted = 'text-xs text-slate-500 dark:text-slate-400';
  // Còn thiếu do server tính lúc tải; sửa ô thì số cũ không còn đúng nên chỉ hiện khi chưa có thay đổi.
  const shortVisible = line.short !== null && !dirty;
  return (
    <>
      <tr className="border-t border-slate-200 dark:border-slate-800">
        <td className="px-3 py-2 align-top">
          <div className="font-semibold">{line.factoryCode}</div>
          <div>{line.materialCode}</div>
          <div className={muted}>{line.materialName}</div>
        </td>
        <td className="px-3 py-2 align-top">
          <div>{line.supplierCode}</div>
          <div className={muted}>{line.poNumber ? `PO ${line.poNumber}` : 'Không PO'}</div>
          {line.note && <div className={muted}>{line.note}</div>}
        </td>
        {line.cells.map((c, d) => {
          const bad = cellErrors.has(`${line.key}:${d}`);
          return (
            <td key={d} className="px-1 py-1 align-top">
              {editable ? (
                <input
                  inputMode="decimal"
                  aria-label={`${line.factoryCode} ${line.materialCode} ${DAY_LABELS[d]} (tấn)`}
                  aria-invalid={bad}
                  className={`${INPUT} w-20 px-2 text-right ${bad ? 'border-red-500 ring-2 ring-red-500/30' : ''}`}
                  value={c}
                  onChange={(e) => onCell(line.key, d, e.target.value)}
                />
              ) : (
                <div className="px-2 py-2 text-right">{c === '' ? <span className="text-slate-400">—</span> : TONS.format(Number(c))}</div>
              )}
            </td>
          );
        })}
        <td className="px-3 py-2 text-right align-top font-semibold">{TONS.format(plannedTotal)}</td>
        {editable && (
          <td className="px-2 py-2 align-top">
            <button type="button" className={BUTTON} aria-label={`Xóa dòng ${line.factoryCode} ${line.materialCode}`} onClick={onRemove}>
              Xóa
            </button>
          </td>
        )}
      </tr>
      <tr className={muted}>
        <td className="px-3 pb-1" colSpan={2}>
          Đã nhận
        </td>
        {line.received.map((v, d) => (
          <td key={d} className="px-2 pb-1 text-right">
            {v === 0 ? '' : TONS.format(v)}
          </td>
        ))}
        <td className="px-3 pb-1 text-right">{TONS.format(receivedTotal)}</td>
        {editable && <td />}
      </tr>
      <tr className={muted}>
        <td className="px-3 pb-2" colSpan={2}>
          Còn thiếu
        </td>
        {line.cells.map((_, d) => (
          <td key={d} className={`px-2 pb-2 text-right ${shortVisible && line.short![d] < 0 ? 'text-amber-700 dark:text-amber-300' : ''}`}>
            {shortVisible && line.short![d] !== 0 ? TONS.format(line.short![d]) : ''}
          </td>
        ))}
        <td className="px-3 pb-2 text-right">{shortVisible ? TONS.format(line.short!.reduce((s, v) => s + v, 0)) : '—'}</td>
        {editable && <td />}
      </tr>
    </>
  );
}
