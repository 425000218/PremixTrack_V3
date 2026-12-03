// Hộp thoại "Chụp lịch" (US-DEL-02, theo SnapshotDialog.tsx của bản FE, TASK-050): chọn phạm vi nhà máy · NCC · loại hàng ('' = tất cả), ghi chú ≤ 200 ký tự,
// bấm "Chụp hình" → ảnh PNG nền trắng lịch giao tuần; tải ảnh hoặc sao chép ảnh. "Xuất theo" (AC-DEL-02.8): một ảnh theo bộ lọc, hoặc mỗi nhà máy / NCC /
// loại hàng / nguyên liệu một ảnh, gom một ZIP. Chụp xong tự tick "Đã gửi" và khóa nút Chụp của đúng phạm vi + tuần đó tới khi bỏ tick; nhật ký tuần
// (AC-DEL-02.9): lưu ở localStorage của trình duyệt này qua snapshotStore.ts (chủ dự án duyệt 29/11/2026, như FE), bị chặn thì báo và vẫn chụp được.
// Ô chọn NCC đánh dấu ✓ NCC đã gửi, xếp xuống cuối, kèm dòng đếm (AC-DEL-02.15 → .17, snapshotSent.ts). Từ 1280 px hộp thoại hai cột: ảnh xem trước
// bên trái, điều khiển và lịch sử bên phải; hẹp hơn một cột, lịch sử gập lại (AC-DEL-02.18, .19).
// Ảnh CHỈ gồm chuyến ĐÃ LƯU: hộp thoại tự tải tuần từ server (quyền xem, đã lọc phạm vi nhà máy ở server, AC-DEL-02.6), không lấy từ lưới đang sửa nên
// không có nháp hay ô chưa lưu (AC-DEL-02.2). Ảnh dựng ở trình duyệt, ứng dụng không gửi email; ô "Lưu vào folder server" gửi từng ảnh lên POST /delivery-plans/snapshots (AC-DEL-02.11).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Copy, Download } from 'lucide-react';
import { useI18n } from '../i18n';
import { useMediaQuery } from '../layout/useMediaQuery';
import { held, heldError, heldLoadError, type Held } from '../purchase-requests/heldMessage';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_INFO, ALERT_WARN } from '../ui/styles';
import { supplierLabelText } from '../ui/supplierNames';
import { getWeek, saveSnapshotImage, type PlanWeek } from './deliveryPlanApi';
import { downloadBlob } from './downloadBlob';
import { tripsFromSaved, type Trip } from './planTrips';
import { canvasToBlob, copyCanvas, drawSnapshot, waitForSnapshotFonts } from './snapshotCanvas';
import { EXPORT_KINDS, exportZipName, fileSafe, filterSnapshotTrips, groupFileName, groupSnapshotTrips, snapshotCategories, type ExportKind, type SnapshotScopeFilter } from './snapshotGroups';
import { buildSnapshotModel, cleanNote, NOTE_MAX, snapshotFactories, snapshotRows, snapshotSuppliers } from './snapshotModel';
import { sentSupplierCodes, sentSummary, sortBySent } from './snapshotSent';
import { browserStorage, isSent, logOfWeek, markSent, noteOf, scopeKey, setNote, unmarkSent, type SnapshotScope } from './snapshotStore';
import { buildZip, zipTimeIn, type ZipEntry } from './zipStore';
import { HelpToggle } from '../ui/help/HelpToggle';

const ICON = 'size-4 shrink-0';

export interface SnapshotDialogProps {
  weekStart: string;
  todayIso: string;
  timeZone: string;
  unsaved: boolean;
  /** Loại hàng theo mã NL (danh mục nguyên liệu); không có thì ''. */
  categoryOf: ReadonlyMap<string, string>;
  /** Tên nhà máy theo mã, cho dòng phạm vi trên ảnh. */
  factoryNames: ReadonlyMap<string, string | null>;
  /** Phạm vi mở sẵn theo bộ lọc đang xem (mã nhà máy, mã NCC; '' = tất cả). */
  initial: { factory: string; supplier: string };
  onClose(): void;
  /** Trạng thái "Đã gửi" đổi → trang cập nhật số trên nút. */
  onChanged(): void;
}

export function SnapshotDialog({ weekStart, todayIso, timeZone, unsaved, categoryOf, factoryNames, initial, onClose, onChanged }: SnapshotDialogProps) {
  const { t, fmt } = useI18n();
  const s = t.deliveryPlans.snap;
  const storage = useMemo(() => browserStorage(), []);
  const [week, setWeek] = useState<PlanWeek | null>(null);
  const [loadError, setLoadError] = useState<Held | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [choice, setChoice] = useState<SnapshotScopeFilter>({ factory: initial.factory, supplier: initial.supplier, category: '' });
  const [note, setNoteText] = useState('');
  const [image, setImage] = useState<{ key: string; url: string; canvas: HTMLCanvasElement; name: string } | null>(null);
  const [exportKind, setExportKind] = useState<ExportKind>('scope');
  const [saveToServer, setSaveToServer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Held | null>(null);
  const [, bump] = useState(0);
  const [logOpen, setLogOpen] = useState(false);
  const split = useMediaQuery('(min-width: 1280px)');
  const urlRef = useRef<string | null>(null);

  // Tuần đã lưu từ server; chỉ theo tuần (bộ lọc của trang không làm hẹp dữ liệu, AC-DEL-02.2)
  useEffect(() => {
    const controller = new AbortController();
    setWeek(null);
    setLoadError(null);
    getWeek({ weekStart }, controller.signal).then(setWeek, (err: unknown) => {
      if (!controller.signal.aborted) setLoadError(heldLoadError(err, (m) => m.deliveryPlans.snap.loadError));
    });
    return () => controller.abort();
  }, [weekStart, reloadKey]);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const catOf = useMemo(() => (code: string) => categoryOf.get(code) ?? '', [categoryOf]);
  const all = useMemo(() => (week ? tripsFromSaved(week.lines, week.days, todayIso) : []), [week, todayIso]);
  // Ô chọn chỉ có giá trị có chuyến đã lưu (AC-DEL-02.7); giá trị đang chọn không còn trong danh sách thì coi là "Tất cả"
  const factories = useMemo(() => snapshotFactories(all), [all]);
  const factory = factories.includes(choice.factory) ? choice.factory : '';
  const categories = useMemo(() => snapshotCategories(filterSnapshotTrips(all, { factory, supplier: '', category: '' }, catOf), catOf), [all, factory, catOf]);
  const category = categories.includes(choice.category) ? choice.category : '';
  const suppliers = useMemo(() => snapshotSuppliers(filterSnapshotTrips(all, { factory, supplier: '', category }, catOf), ''), [all, factory, category, catOf]);
  const supplier = suppliers.some((x) => x.code === choice.supplier) ? choice.supplier : '';
  const scope: SnapshotScopeFilter = { factory, supplier, category };
  const trips = useMemo(() => filterSnapshotTrips(all, { factory, supplier, category }, catOf), [all, factory, supplier, category, catOf]);
  const rows = snapshotRows(trips);
  const snapScope: SnapshotScope = { weekStart, ...scope };
  const currentKey = scopeKey(snapScope);
  const cleaned = cleanNote(note);
  const locked = isSent(storage, snapScope);
  const imageKey = `${currentKey}|${cleaned}`;
  const shown = image && image.key === imageKey ? image : null;
  const groups = useMemo(() => groupSnapshotTrips(exportKind, trips, { factory, supplier, category }, catOf), [exportKind, trips, factory, supplier, category, catOf]);
  const log = logOfWeek(storage, weekStart);
  // Đọc lại mỗi lần vẽ nên tick / bỏ tick là ✓, thứ tự và dòng đếm đổi ngay (AC-DEL-02.17)
  const sentCodes = sentSupplierCodes(log);
  const supplierCount = sentSummary(all.map((tr) => tr.supplierCode), sentCodes);

  // Ghi chú nhớ theo phạm vi (trình duyệt này)
  useEffect(() => {
    setNoteText(noteOf(storage, { weekStart, factory, supplier, category }));
  }, [storage, weekStart, factory, supplier, category]);

  const supplierName = (code: string) => {
    const x = all.find((tr) => tr.supplierCode === code);
    return x ? `${code} · ${supplierLabelText({ name: x.supplierName, shortName: x.supplierShortName })}` : code;
  };
  const scopeText = (sc: SnapshotScopeFilter) =>
    s.scopeText(sc.factory ? s.factoryText(sc.factory, factoryNames.get(sc.factory) ?? null) : s.allFactories, sc.supplier ? supplierName(sc.supplier) : s.allSuppliers, sc.category || s.allCategories);
  const range = week ? `${fmt.date(week.days[0], timeZone).slice(0, 5)} – ${fmt.date(week.days[6], timeZone)}` : '';

  /** Vẽ ảnh cho một tập chuyến với dòng phạm vi cho trước, chờ font xong trước khi vẽ (AC-DEL-02.7). */
  async function makeCanvas(rowsToDraw: Trip[], scopeLine: string, now: Date): Promise<HTMLCanvasElement> {
    if (!week) throw new Error('no-week');
    const model = buildSnapshotModel(rowsToDraw, week.days, todayIso);
    if (!model) throw new Error('empty');
    await waitForSnapshotFonts();
    return drawSnapshot(
      model,
      {
        title: s.canvasTitle,
        scopeLine,
        week: s.canvasWeek(fmt.date(week.days[0], timeZone).slice(0, 5), fmt.date(week.days[6], timeZone)),
        unit: s.canvasUnit,
        total: s.canvasTotal(fmt.dec(model.totalTons, 3)),
        factoryLegend: s.canvasFactory,
        supplierLegend: s.canvasSupplier,
        noPo: t.deliveryPlans.grid.noPo,
        today: s.canvasToday,
        trips: s.canvasTrips,
        footer: s.canvasFooter(fmt.dateTime(now, timeZone)),
        weekdays: t.deliveryPlans.weekdaysLong,
        ddmm: (iso) => fmt.date(iso, timeZone).slice(0, 5),
        tons: (n) => fmt.dec(n, 3),
      },
      cleaned,
    );
  }

  /** Chụp phạm vi đang chọn, hiện ảnh, tự tick "Đã gửi" (AC-DEL-02.9). */
  async function capture() {
    if (locked || !week || busy) return;
    if (trips.length === 0) return setNotice(held((m) => m.deliveryPlans.snap.noTrips));
    setBusy(true);
    setNotice(null);
    try {
      const now = new Date();
      const canvas = await makeCanvas(trips, scopeText(scope), now);
      const blob = await canvasToBlob(canvas);
      if (!blob) throw new Error('empty');
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = URL.createObjectURL(blob);
      const label = groupSnapshotTrips('scope', trips, scope, catOf)[0]?.label ?? 'tat-ca';
      setImage({ key: imageKey, url: urlRef.current, canvas, name: groupFileName(label, weekStart) });
      const saved = markSent(storage, snapScope, rows, now);
      // Khác FE: bị chặn thì không nói "đã tự đánh dấu" (thực ra không lưu được), chỉ báo storageBlocked
      setNotice(held((m) => (saved ? m.deliveryPlans.snap.captured : m.deliveryPlans.snap.storageBlocked)));
      bump((n) => n + 1);
      onChanged();
    } catch {
      setNotice(held((m) => m.deliveryPlans.snap.failed));
    } finally {
      setBusy(false);
    }
  }

  function setSent(sc: SnapshotScope, sent: boolean) {
    let ok: boolean;
    if (sent) {
      // Đánh dấu lại không có ảnh mới: giữ số dòng cũ nếu có
      const old = log.find((e) => scopeKey(e.scope) === scopeKey(sc));
      ok = markSent(storage, sc, old?.rows ?? rows, new Date());
    } else ok = unmarkSent(storage, sc);
    setNotice(held((m) => (!ok ? m.deliveryPlans.snap.storageBlocked : sent ? m.deliveryPlans.snap.marked : m.deliveryPlans.snap.unmarked)));
    bump((n) => n + 1);
    onChanged();
  }

  async function download() {
    if (!shown) return;
    setBusy(true);
    setNotice(null);
    try {
      const blob = await canvasToBlob(shown.canvas);
      if (!blob) throw new Error('empty');
      downloadBlob(blob, shown.name);
      setNotice(held((m) => m.deliveryPlans.snap.pngDone(shown.name)));
    } catch {
      setNotice(held((m) => m.deliveryPlans.snap.failed));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!shown) return;
    setBusy(true);
    setNotice(null);
    try {
      const ok = await copyCanvas(shown.canvas);
      setNotice(held((m) => (ok ? m.deliveryPlans.snap.copied : m.deliveryPlans.snap.copyBlocked)));
    } finally {
      setBusy(false);
    }
  }

  /** "Xuất theo": mỗi nhóm một ảnh, gom một ZIP (một nhóm thì tải PNG), hoặc lưu từng ảnh vào folder server (AC-DEL-02.11). Không đánh dấu "Đã gửi" (như FE). */
  async function exportAll() {
    if (!week || busy) return;
    if (groups.length === 0) return setNotice(held((m) => m.deliveryPlans.snap.noTrips));
    setBusy(true);
    try {
      const now = new Date();
      const files: ZipEntry[] = [];
      let folder = '';
      for (const [i, g] of groups.entries()) {
        setNotice(held((m) => m.deliveryPlans.snap.exportProgress(fmt.int(i + 1), fmt.int(groups.length))));
        const scopeLine = [scopeText(g), g.material].filter(Boolean).join(' · ');
        const blob = await canvasToBlob(await makeCanvas(g.trips, scopeLine, now));
        if (!blob) throw new Error('empty');
        // AC-DEL-02.11: gửi từng ảnh lên máy chủ; nhãn đã làm sạch (server kiểm lại và tự dựng tên file, thư mục)
        if (saveToServer) folder = (await saveSnapshotImage({ label: fileSafe(g.label).replace(/\.{2,}/g, '.'), weekStart, png: blob })).folder;
        else files.push({ name: groupFileName(g.label, weekStart), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      if (saveToServer) {
        setNotice(held((m) => m.deliveryPlans.snap.savedToServer(fmt.int(groups.length), folder)));
        return;
      }
      if (files.length === 1) {
        const only = files[0];
        downloadBlob(new Blob([only.data as BlobPart], { type: 'image/png' }), only.name);
        setNotice(held((m) => m.deliveryPlans.snap.pngDone(only.name)));
      } else {
        const name = exportZipName(exportKind, weekStart);
        downloadBlob(buildZip(files, zipTimeIn(now, timeZone)), name);
        setNotice(held((m) => m.deliveryPlans.snap.exportedZip(fmt.int(files.length), name)));
      }
    } catch (err) {
      // Lỗi server (409 chưa bật thư mục, 424 không ghi được, 400…) hiện đúng thông báo server; còn lại báo chung
      setNotice(heldError(err, (m) => m.deliveryPlans.snap.failed) ?? held((m) => m.deliveryPlans.snap.failed));
    } finally {
      setBusy(false);
    }
  }

  const ready = week !== null;
  const hasTrips = ready && all.length > 0;
  const twoColumns = split && hasTrips;
  // Ảnh luôn nền trắng nên khung xem trước cũng trắng ở chế độ tối; cuộn trong khung, trang không tràn (AC-ALL-07.6)
  const preview = shown ? (
    <div className="relative max-h-[46vh] shrink-0 overflow-auto rounded-card border border-line xl:max-h-none xl:min-h-0 xl:flex-1" style={{ background: 'var(--snapshot-paper)', color: 'var(--snapshot-ink)' }} tabIndex={0} role="region" aria-label={s.title}>
      <img src={shown.url} alt={s.imageAlt(scopeText(scope))} className="block h-auto w-[56rem] max-w-none" />
    </div>
  ) : (
    <div className="grid min-h-28 place-items-center rounded-card border border-dashed border-line-strong p-4 text-center text-sm text-fg-muted xl:flex-1">{locked ? s.locked : s.noImage}</div>
  );
  return (
    <Dialog title={s.title} onClose={onClose} split>
      <HelpToggle topic="delivery.snapshot" lines={[s.intro]} />
      {unsaved && (
        <div role="status" className={ALERT_WARN}>
          {s.unsaved}
        </div>
      )}
      {loadError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{loadError.msg(t)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.deliveryPlans.retry}</Button>
        </div>
      )}
      {!ready && !loadError && <p className="text-sm text-fg-muted">{s.loading}</p>}
      {ready && all.length === 0 && (
        <div role="status" className={ALERT_INFO}>
          {s.none}
        </div>
      )}
      {/* Từ 1280 px: ảnh bên trái, điều khiển và lịch sử bên phải (điều khiển cuộn riêng, lịch sử ghim ở đáy cột). Hẹp hơn: `contents` để mọi khối nằm thẳng một cột như trước. */}
      <div className={twoColumns ? 'grid min-h-0 grid-cols-[minmax(0,1fr)_26rem] grid-rows-[minmax(0,1fr)] gap-4' : 'contents'}>
        {twoColumns && <div className="flex min-h-0 min-w-0 flex-col">{preview}</div>}
        <div className={twoColumns ? 'flex min-h-0 flex-col gap-3' : 'contents'}>
          <div className={twoColumns ? 'relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1' : 'contents'}>
            {hasTrips && (
              <>
                <div className="grid shrink-0 gap-3 sm:grid-cols-3 xl:grid-cols-2">
                  <Field label={s.factory}>
                    {(c) => (
                      <Select {...c} value={factory} disabled={busy} onChange={(e) => setChoice({ ...choice, factory: e.target.value })}>
                        <option value="">{s.allFactories}</option>
                        {factories.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={s.supplier} className="xl:order-last xl:col-span-2" hint={s.supplierSent(fmt.int(supplierCount.sent), fmt.int(supplierCount.total))}>
                    {(c) => (
                      <Select {...c} value={supplier} disabled={busy} onChange={(e) => setChoice({ ...choice, supplier: e.target.value })}>
                        <option value="">{s.allSuppliers}</option>
                        {sortBySent(suppliers, sentCodes).map((x) => (
                          <option key={x.code} value={x.code}>
                            {sentCodes.has(x.code) ? '✓ ' : ''}
                            {x.code} · {supplierLabelText({ name: x.name, shortName: x.shortName })}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={s.category}>
                    {(c) => (
                      <Select {...c} value={category} disabled={busy} onChange={(e) => setChoice({ ...choice, category: e.target.value })}>
                        <option value="">{s.allCategories}</option>
                        {categories.map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <p className="text-xs text-fg-muted">{s.summary(range, scopeText(scope), fmt.int(rows))}</p>
                <Field label={s.note} hint={s.noteHint(fmt.int(note.length), fmt.int(NOTE_MAX))}>
                  {(c) => (
                    <Input
                      {...c}
                      type="text"
                      maxLength={NOTE_MAX}
                      value={note}
                      placeholder={s.notePlaceholder}
                      disabled={locked}
                      onChange={(e) => {
                        setNoteText(e.target.value);
                        setNote(storage, snapScope, e.target.value);
                      }}
                    />
                  )}
                </Field>
                {!split && preview}
                {(shown || locked) && (
                  <label className={`flex items-start gap-2.5 rounded-card border p-3 text-sm ${locked ? 'border-success bg-success-soft text-success-soft-fg' : 'border-line bg-surface-muted'}`}>
                    <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={locked} onChange={(e) => setSent(snapScope, e.target.checked)} />
                    <span>
                      <b className="block">{locked ? s.sent : s.notSent}</b>
                      <small className="text-xs leading-relaxed">
                        {locked ? s.sentHelp : s.notSentHelp} {s.noEmail} {s.localNote}
                      </small>
                    </span>
                  </label>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" disabled={locked || busy || trips.length === 0} onClick={() => void capture()}>
                    <Camera aria-hidden="true" className={ICON} />
                    {locked ? s.lockedLabel : s.capture}
                  </Button>
                  <Button disabled={!shown || busy} onClick={() => void download()}>
                    <Download aria-hidden="true" className={ICON} />
                    {s.download}
                  </Button>
                  <Button disabled={!shown || busy} onClick={() => void copy()}>
                    <Copy aria-hidden="true" className={ICON} />
                    {s.copy}
                  </Button>
                </div>
                <div className="flex flex-wrap items-end gap-3 rounded-card border border-line p-3">
                  <Field label={s.exportKind} className="w-full sm:w-56">
                    {(c) => (
                      <Select {...c} value={exportKind} disabled={busy} onChange={(e) => setExportKind(e.target.value as ExportKind)}>
                        {EXPORT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {s.kinds[k]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <label className="flex items-center gap-1.5 pb-2 text-sm font-medium" title={s.saveToServerHint}>
                    <input type="checkbox" className="size-4 accent-primary" checked={saveToServer} disabled={busy} onChange={(e) => setSaveToServer(e.target.checked)} />
                    {s.saveToServer}
                  </label>
                  <Button className="sm:ml-auto" disabled={busy || groups.length === 0} onClick={() => void exportAll()}>
                    <Download aria-hidden="true" className={ICON} />
                    {s.exportButton(fmt.int(groups.length))}
                  </Button>
                  <p className="w-full text-xs text-fg-muted">{s.exportHint}</p>
                </div>
              </>
            )}
            {notice && (
              <div role="status" className={ALERT_INFO}>
                {notice.msg(t)}
              </div>
            )}
          </div>
          {log.length > 0 && !split && (
            <Button className="shrink-0" aria-expanded={logOpen} onClick={() => setLogOpen((o) => !o)}>
              {s.logToggle(fmt.int(log.length))}
              <span aria-hidden="true">{logOpen ? '▴' : '▾'}</span>
            </Button>
          )}
          {log.length > 0 && (split || logOpen) && (
            <section className={`shrink-0 rounded-card border border-line ${split ? 'relative max-h-[30vh] overflow-y-auto' : 'overflow-hidden'}`}>
              <h3 className="flex flex-wrap justify-between gap-2 border-b border-line px-3 py-2 text-xs font-semibold">
                <span>{s.logTitle}</span>
                <span className="font-normal text-fg-muted">{s.logHint}</span>
              </h3>
              <ul>
                {log.map((e) => (
                  <li key={scopeKey(e.scope)} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2 text-xs last:border-b-0">
                    <b className="min-w-0 break-words">{scopeText(e.scope)}</b>
                    <span className="text-fg-muted">
                      {s.logRows(fmt.int(e.rows))} · {fmt.dateTime(new Date(e.at), timeZone)}
                    </span>
                    <label className="ml-auto flex items-center gap-1.5 font-semibold">
                      <input type="checkbox" className="size-4 accent-primary" checked={e.sent} onChange={(ev) => setSent(e.scope, ev.target.checked)} />
                      {s.sent}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Dialog>
  );
}
