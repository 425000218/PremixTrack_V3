// Hộp thoại "Chụp lịch" (US-DEL-02): chọn một NCC (tùy chọn một nhà máy nhận, ghi chú ≤ 200 ký tự) → ảnh PNG nền trắng lịch giao tuần để gửi NCC; tải ảnh,
// sao chép ảnh, hoặc "Tải tất cả NCC" thành một ZIP. Ảnh CHỈ gồm chuyến ĐÃ LƯU: hộp thoại tự tải tuần từ server (quyền xem, đã lọc phạm vi nhà máy ở server,
// AC-DEL-02.6), không lấy từ lưới đang sửa nên không có nháp hay ô chưa lưu (AC-DEL-02.2). Ảnh dựng ở trình duyệt: không gửi email, không lưu ảnh ở server,
// KHÔNG ghi trạng thái "Đã gửi" và không dùng localStorage (khác bản FE, giữ AC-ALL-07.4).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { held, heldLoadError, type Held } from '../purchase-requests/heldMessage';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_INFO, ALERT_WARN } from '../ui/styles';
import { supplierLabelText } from '../ui/supplierNames';
import { getWeek, type PlanWeek } from './deliveryPlanApi';
import { downloadBlob } from './downloadBlob';
import { tripsFromSaved } from './planTrips';
import { canvasToBlob, copyCanvas, drawSnapshot, waitForSnapshotFonts } from './snapshotCanvas';
import { buildSnapshotModel, cleanNote, NOTE_MAX, snapshotFactories, snapshotFileName, snapshotSuppliers, snapshotZipName, type SnapshotModel } from './snapshotModel';
import { buildZip, zipTimeIn, type ZipEntry } from './zipStore';

export function SnapshotDialog({ weekStart, todayIso, timeZone, unsaved, onClose }: { weekStart: string; todayIso: string; timeZone: string; unsaved: boolean; onClose(): void }) {
  const { t, fmt } = useI18n();
  const s = t.deliveryPlans.snap;
  const [week, setWeek] = useState<PlanWeek | null>(null);
  const [loadError, setLoadError] = useState<Held | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [supplierChoice, setSupplierChoice] = useState('');
  const [factory, setFactory] = useState('');
  const [note, setNote] = useState('');
  const [image, setImage] = useState<{ url: string; supplier: string } | null>(null);
  const [renderError, setRenderError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Held | null>(null);
  const urlRef = useRef<string | null>(null);

  // Tuần đã lưu từ server; chỉ theo tuần (bộ lọc của trang không làm hẹp ảnh, AC-DEL-02.2)
  useEffect(() => {
    const controller = new AbortController();
    setWeek(null);
    setLoadError(null);
    getWeek({ weekStart }, controller.signal).then(setWeek, (err: unknown) => {
      if (!controller.signal.aborted) setLoadError(heldLoadError(err, (m) => m.deliveryPlans.snap.loadError));
    });
    return () => controller.abort();
  }, [weekStart, reloadKey]);

  const saved = useMemo(() => (week ? tripsFromSaved(week.lines, week.days, todayIso) : []), [week, todayIso]);
  const factories = useMemo(() => snapshotFactories(saved), [saved]);
  const suppliers = useMemo(() => snapshotSuppliers(saved, factory), [saved, factory]);
  const supplier = suppliers.some((x) => x.code === supplierChoice) ? supplierChoice : (suppliers[0]?.code ?? '');
  const cleaned = cleanNote(note);
  const model = useMemo(() => (week && supplier ? buildSnapshotModel(saved, week.days, supplier, factory) : null), [week, saved, supplier, factory]);

  /** Dựng canvas cho một mô hình, chờ font xong trước khi vẽ (AC-DEL-02.7); thời điểm chụp = lúc gọi. */
  async function makeCanvas(m: SnapshotModel): Promise<HTMLCanvasElement> {
    await waitForSnapshotFonts();
    const days = m.days.map((d) => d.iso);
    return drawSnapshot(
      m,
      {
        title: s.canvasTitle,
        weekRange: `${fmt.date(days[0], timeZone).slice(0, 5)} – ${fmt.date(days[6], timeZone)}`,
        unit: s.canvasUnit,
        factoryLine: m.factoryCode ? s.canvasFactory(m.factoryCode) : null,
        emptyDay: s.canvasEmptyDay,
        sunday: s.canvasSunday,
        noPo: t.deliveryPlans.grid.noPo,
        trips: s.canvasTrips,
        footer: s.canvasFooter(fmt.dateTime(new Date(), timeZone)),
        weekdays: t.deliveryPlans.weekdaysLong,
        ddmm: (iso) => fmt.date(iso, timeZone).slice(0, 5),
        tons: (n) => fmt.dec(n, 3),
      },
      cleaned,
    );
  }

  // Xem trước: vẽ lại khi đổi NCC, nhà máy, ghi chú hoặc ngôn ngữ
  useEffect(() => {
    let alive = true;
    if (!model) {
      setImage(null);
      return;
    }
    setRenderError(false);
    makeCanvas(model)
      .then(canvasToBlob)
      .then((blob) => {
        if (!alive) return;
        if (!blob) return setRenderError(true);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(blob);
        setImage({ url: urlRef.current, supplier: `${model.supplierCode} · ${model.supplierName}` });
      })
      .catch(() => alive && setRenderError(true));
    return () => {
      alive = false;
    };
    // makeCanvas dựng từ t, fmt, timeZone, cleaned: theo dõi đúng các giá trị đó
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, cleaned, t, timeZone]);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  async function download() {
    if (!model || !week) return;
    setBusy(true);
    setNotice(null);
    try {
      const blob = await canvasToBlob(await makeCanvas(model));
      if (!blob) throw new Error('empty');
      const name = snapshotFileName(model.supplierCode, week.weekStart);
      downloadBlob(blob, name);
      setNotice(held((m) => m.deliveryPlans.snap.pngDone(name)));
    } catch {
      setNotice(held((m) => m.deliveryPlans.snap.failed));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!model) return;
    setBusy(true);
    setNotice(null);
    try {
      const ok = await copyCanvas(await makeCanvas(model));
      setNotice(held((m) => (ok ? m.deliveryPlans.snap.copied : m.deliveryPlans.snap.copyBlocked)));
    } finally {
      setBusy(false);
    }
  }

  /** Mỗi NCC có chuyến đã lưu (trong nhà máy đã chọn) một ảnh trong một ZIP (AC-DEL-02.4). */
  async function downloadAll() {
    if (!week || suppliers.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const files: ZipEntry[] = [];
      for (const sup of suppliers) {
        const m = buildSnapshotModel(saved, week.days, sup.code, factory);
        if (!m) continue;
        const blob = await canvasToBlob(await makeCanvas(m));
        if (!blob) throw new Error('empty');
        files.push({ name: snapshotFileName(sup.code, week.weekStart), data: new Uint8Array(await blob.arrayBuffer()) });
      }
      const name = snapshotZipName(week.weekStart);
      downloadBlob(buildZip(files, zipTimeIn(new Date(), timeZone)), name);
      setNotice(held((m) => m.deliveryPlans.snap.zipDone(fmt.int(files.length), name)));
    } catch {
      setNotice(held((m) => m.deliveryPlans.snap.failed));
    } finally {
      setBusy(false);
    }
  }

  const ready = week !== null;
  return (
    <Dialog title={s.title} onClose={onClose} wide>
      <p className="text-sm text-fg-muted">{s.intro}</p>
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
      {ready && saved.length === 0 && (
        <div role="status" className={ALERT_INFO}>
          {s.none}
        </div>
      )}
      {ready && saved.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={s.supplier}>
              {(c) => (
                <Select {...c} value={supplier} onChange={(e) => setSupplierChoice(e.target.value)}>
                  {suppliers.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.code} · {supplierLabelText({ name: x.name, shortName: x.shortName })}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={s.factory}>
              {(c) => (
                <Select {...c} value={factory} onChange={(e) => setFactory(e.target.value)}>
                  <option value="">{s.allFactories}</option>
                  {factories.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <Field label={s.note} hint={s.noteHint(fmt.int(note.length), fmt.int(NOTE_MAX))}>
            {(c) => <Input {...c} type="text" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {renderError && (
            <div role="alert" className={ALERT_ERROR}>
              {s.renderFailed}
            </div>
          )}
          {/* Ảnh luôn nền trắng nên khung xem trước cũng trắng ở chế độ tối; cuộn ngang trong khung, trang không tràn (AC-ALL-07.6) */}
          <div className="max-h-[40vh] overflow-auto rounded-card border border-line" style={{ background: 'var(--snapshot-paper)', color: 'var(--snapshot-ink)' }} tabIndex={0} role="region" aria-label={s.title}>
            {image ? <img src={image.url} alt={s.imageAlt(image.supplier)} className="block h-auto w-[56rem] max-w-none" /> : <p className="p-4 text-sm">{s.rendering}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!model || busy || !image} onClick={() => void download()}>
              {s.download}
            </Button>
            <Button disabled={!model || busy || !image} onClick={() => void copy()}>
              {s.copy}
            </Button>
            <Button disabled={suppliers.length === 0 || busy} onClick={() => void downloadAll()}>
              {busy ? s.working : s.downloadAll(fmt.int(suppliers.length))}
            </Button>
          </div>
        </>
      )}
      {notice && (
        <div role="status" className={ALERT_INFO}>
          {notice.msg(t)}
        </div>
      )}
    </Dialog>
  );
}
