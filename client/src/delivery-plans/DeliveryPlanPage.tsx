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
import { addNeed } from '../purchase-requests/purchaseNeedApi';
import { errorText } from '../purchase-requests/RequestDialogs';
import { AddLineDialog, type NewLine } from './AddLineDialog';
import { getSuggestions, getWeek, saveWeek, type PlanLine, type PlanSuggestions, type PlanWarning, type PlanWeek, type SaveLine } from './deliveryPlanApi';
import { applySuggestions, type DraftLine } from './planDraft';

const TONS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const DAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const CELL_FIELD = /^lines\[(\d+)\]\.planned\[(\d+)\]$/;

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
  const canAddNeed = can(user, 'purchase-need.edit');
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
  const [suggesting, setSuggesting] = useState(false);
  /** Kết quả "Đề xuất" lần bấm gần nhất (khung thiếu nguồn, thông báo); bỏ khi đổi tuần, bộ lọc, tải lại. */
  const [suggestion, setSuggestion] = useState<PlanSuggestions | null>(null);
  const [suggestNotes, setSuggestNotes] = useState<string[]>([]);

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
        setSuggestion(null);
        setSuggestNotes([]);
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

  /** Nút "Đề xuất" (BR-36b): chỉ chạy khi bấm, tại tuần và bộ lọc nhà máy, nguyên liệu đang xem; chỉ điền nháp, chưa ghi CSDL. */
  async function suggest() {
    if (!week) return;
    setSuggesting(true);
    setNotice(null);
    setSaveErrors([]);
    try {
      const sug = await getSuggestions({ weekStart: week.weekStart, factoryId: factoryId || undefined, materialId: materialId || undefined });
      setSuggestion(sug);
      if (sug.status !== 'OK') {
        setSuggestNotes([sug.message ?? (sug.status === 'PAST_WEEK' ? 'Tuần đã qua' : 'Chưa có ngày chốt')]);
        return;
      }
      const name = (id: number) => suppliers.find((s) => s.supplierId === id)?.supplierName;
      const result = applySuggestions(draft, sug, name, nextKey);
      setDraft(result.rows);
      const notes = [result.filled > 0 ? `Đã điền ${result.filled} ô nháp (chưa lưu, bấm "Lưu kế hoạch" để ghi)` : 'Không có đề xuất nào cho tuần này'];
      if (result.kept.length > 0) notes.push(`Giữ số đã có, bỏ đề xuất ở ${result.kept.length} ô: ${result.kept.join('; ')}`);
      if (result.skipped.length > 0) notes.push(`Không điền được: ${result.skipped.join('; ')}`);
      for (const p of sug.pairs) {
        if (p.beforeWeekCount > 0) notes.push(`${p.factoryCode} · ${p.materialCode}: có ${p.beforeWeekCount} lần giao đề xuất trước tuần này chưa lên kế hoạch`);
      }
      setSuggestNotes(notes);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setSuggestNotes([err instanceof ApiError ? err.message : 'Không lấy được đề xuất lịch giao']);
    } finally {
      setSuggesting(false);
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
            <button type="button" className={BUTTON} disabled={!editable || suggesting} onClick={() => void suggest()} title="Điền nháp lịch giao cho mọi cặp trong bộ lọc (chưa ghi cho tới khi Lưu)">
              {suggesting ? 'Đang tính…' : 'Đề xuất'}
            </button>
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
      {suggestNotes.length > 0 && (
        <div role="status" className={suggestion?.status === 'OK' ? ALERT_OK : ALERT_WARN}>
          <ul className="list-disc pl-5">
            {suggestNotes.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <ShortagePanel suggestion={suggestion} canAddNeed={canAddNeed} />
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
  const draftRow = line.draft ? 'bg-violet-50 dark:bg-violet-950/30' : '';
  // Còn thiếu do server tính lúc tải; sửa ô thì số cũ không còn đúng nên chỉ hiện khi chưa có thay đổi.
  const shortVisible = line.short !== null && !dirty;
  return (
    <>
      <tr className={`border-t border-slate-200 dark:border-slate-800 ${draftRow}`}>
        <td className="px-3 py-2 align-top">
          <div className="font-semibold">
            {line.factoryCode}
            {line.draft && <span className="ml-2 rounded bg-violet-600 px-1.5 py-0.5 text-xs font-semibold text-white">Nháp</span>}
          </div>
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
          const hint = c !== '' ? line.hints?.[d] : undefined;
          return (
            <td key={d} className={`px-1 py-1 align-top ${hint ? 'bg-violet-100 dark:bg-violet-900/40' : ''}`}>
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
              {hint && (
                <span className="block text-right text-xs text-violet-700 dark:text-violet-300" title={hint} aria-label={`Giải thích đề xuất: ${hint.split(String.fromCharCode(10)).join('; ')}`}>
                  ⓘ đề xuất
                </span>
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

type NeedMark = { state: 'busy' } | { state: 'added' | 'updated'; kg: number } | { state: 'error'; message: string };

/**
 * Khung "thiếu nguồn" (AC-SUP-05.2): PO còn lại không đủ. Nút "Đưa vào danh sách cần mua" (F08b, AC-SUP-10.1, .2; cần purchase-need.edit) chỉ gửi cặp;
 * lượng ghi vào danh sách do server tính tới hết 28 ngày dự phóng + mức an toàn (Q-027), khác số "thiếu" của tuần đang xem ở trên.
 * Hệ thống không tự tạo đề nghị mua (đặc tả 5.9).
 */
function ShortagePanel({ suggestion, canAddNeed }: { suggestion: PlanSuggestions | null; canAddNeed: boolean }) {
  const [marks, setMarks] = useState<Record<string, NeedMark>>({});
  const short = suggestion?.pairs.filter((p) => p.shortage) ?? [];
  if (short.length === 0) return null;

  async function put(factoryId: number, materialId: number) {
    const key = `${factoryId}|${materialId}`;
    setMarks((m) => ({ ...m, [key]: { state: 'busy' } }));
    try {
      const { need, created } = await addNeed(factoryId, materialId);
      setMarks((m) => ({ ...m, [key]: { state: created ? 'added' : 'updated', kg: need.shortageKg } }));
    } catch (err) {
      const message = errorText(err, 'Không đưa vào danh sách cần mua được');
      if (message !== null) setMarks((m) => ({ ...m, [key]: { state: 'error', message } }));
    }
  }

  return (
    <div role="status" className={ALERT_WARN} aria-label="Thiếu nguồn">
      <p className="font-semibold">Thiếu nguồn (PO còn lại không đủ), cần mua thêm:</p>
      <ul className="mt-1 flex flex-col gap-1">
        {short.map((p) => (
          <li key={`${p.factoryId}|${p.materialId}`} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {p.factoryCode} · {p.materialCode} {p.materialName}: thiếu từ {formatDate(p.shortage!.fromDate)}, {TONS.format(p.shortage!.tons)} tấn
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {mark(marks[`${p.factoryId}|${p.materialId}`])}
              <button
                type="button"
                className={BUTTON}
                disabled={!canAddNeed || marks[`${p.factoryId}|${p.materialId}`]?.state === 'busy'}
                title={canAddNeed ? 'Ghi cặp vào danh sách cần mua (không tự tạo đề nghị mua)' : 'Cần quyền purchase-need.edit (PLANNER)'}
                onClick={() => put(p.factoryId, p.materialId)}
              >
                Đưa vào danh sách cần mua
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">
        Số "thiếu" ở trên tính tới hết tuần đang xem. Danh sách cần mua ghi lượng thiếu tới hết 28 ngày dự phóng + mức an toàn (server tính lại tại ngày chốt mới
        nhất); thêm lại cặp đang chờ thì cập nhật lượng, không thêm dòng.
      </p>
    </div>
  );
}

function mark(m: NeedMark | undefined) {
  if (!m) return null;
  if (m.state === 'busy') return <span className="text-xs">Đang ghi…</span>;
  if (m.state === 'error') {
    return (
      <span role="alert" className="text-xs text-red-700 dark:text-red-400">
        {m.message}
      </span>
    );
  }
  return (
    <span role="status" className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
      {m.state === 'added' ? 'Đã thêm' : 'Đã cập nhật'}: {TONS.format(m.kg / 1000)} tấn tới hết 28 ngày
    </span>
  );
}
