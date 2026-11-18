// Tab "Cấu hình chung" (F02b, US-ADM-05): 17 tham số cfg_System. Mọi người đã đăng nhập xem được (A5); chỉ người có
// system-config.edit (ADMIN) thấy nút Lưu. Luật (BR-12 thứ tự ngưỡng, BR-12b không làm sai ghi đè của cặp) do server kiểm:
// 400 hiện lỗi từng ô, 409 hiện danh sách cặp cần sửa hoặc xóa ghi đè. Mức cảnh báo của vị thế đổi theo vì vị thế đọc cấu hình mỗi lần tính.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { ALERT_ERROR, ALERT_OK } from '../ui/styles';
import { FieldBox as Field, Input, Select } from '../ui/Field';
import { getSystemConfig, saveSystemConfig, type SystemConfig, type SystemConfigInput } from './catalogWriteApi';

type Key = keyof SystemConfigInput;
type GroupId = 'thresholds' | 'usage' | 'poLate' | 'delivery' | 'flags' | 'stale' | 'transferRequest';

/** Khung các nhóm ô: chỉ có mã khóa và thứ tự; chữ (tiêu đề, ghi chú, nhãn, gợi ý) lấy từ từ điển `catalog.config`. */
const GROUPS: { id: GroupId; fields: Key[] }[] = [
  { id: 'thresholds', fields: ['criticalDays', 'warningDays', 'overstockDays', 'overstockDaysLowUsage', 'lowUsageKgPerMonth'] },
  { id: 'usage', fields: ['standardMonthDays', 'minActiveDays', 'actualWindowDays'] },
  { id: 'poLate', fields: ['poLateMonths', 'poAgeReference'] },
  { id: 'delivery', fields: ['deliveryDays', 'bulkDeliveryKg'] },
  { id: 'flags', fields: ['unusedStockDays', 'reorderCoverDays', 'usageDeviationPct'] },
  { id: 'stale', fields: ['staleDataDays', 'transitAlertDays'] },
  // AC-SUP-13.11: số ngày vận chuyển điều chuyển 0 → 30 (BR-64); chữ ở i18n/messages/transferRequests.ts.
  { id: 'transferRequest', fields: ['transferLeadDays'] },
];
const HINT_KEYS: Key[] = ['criticalDays', 'actualWindowDays', 'staleDataDays', 'transferLeadDays'];
const PO_AGE_OPTIONS = ['SNAPSHOT', 'TODAY'] as const;

const ALL_KEYS = GROUPS.flatMap((g) => g.fields);

function toForm(c: SystemConfig): Record<Key, string> {
  return Object.fromEntries(ALL_KEYS.map((k) => [k, String(c[k])])) as Record<Key, string>;
}

export function ConfigTab({ onChanged }: { onChanged(config: SystemConfig): void }) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm `load` chạy lại và ghi đè form đang sửa dở.
  const tRef = useRef(t);
  tRef.current = t;
  const c = t.catalog.config;
  const labelOf = (key: Key): string => (key === 'transferLeadDays' ? t.transferRequests.config.leadDays : (c.field[key as keyof typeof c.field] ?? key));
  const hintOf = (key: Key): string => (key === 'transferLeadDays' ? t.transferRequests.config.leadDaysHint : c.hint[key as keyof typeof c.hint]);
  const groupText = (id: GroupId) => (id === 'transferRequest' ? t.transferRequests.config.group : c.group[id]);
  const canEdit = can(user, 'system-config.edit');
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [form, setForm] = useState<Record<Key, string> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; details: { field?: string; message: string }[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    getSystemConfig()
      .then((c) => {
        setConfig(c);
        setForm(toForm(c));
        onChanged(c);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) return;
        setLoadError(err instanceof ApiError ? err.message : tRef.current.catalog.config.loadFailed);
      });
  }, [onChanged]);

  useEffect(load, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setNotice(null);
    const input = {} as Record<string, number | string>;
    for (const k of ALL_KEYS) {
      if (k === 'poAgeReference') {
        input[k] = form[k];
        continue;
      }
      const n = Number(form[k].trim().replace(',', '.'));
      if (form[k].trim() === '' || !Number.isFinite(n)) return setError({ message: c.mustBeNumber(labelOf(k)), details: [] });
      input[k] = n;
    }
    setBusy(true);
    try {
      const saved = await saveSystemConfig(input as unknown as SystemConfigInput);
      setConfig(saved);
      setForm(toForm(saved));
      onChanged(saved);
      setNotice(c.saved);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status !== 401) setError({ message: err.message, details: err.details });
      } else {
        setError({ message: c.saveFailed, details: [] });
      }
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
        <span>{localizeApiMessage(loadError)}</span>
        <Button onClick={load}>
          {t.catalog.common.retry}
        </Button>
      </div>
    );
  }
  if (!config || !form) return <p className="text-sm text-fg-muted">{t.catalog.common.loading}</p>;

  const conflict = error?.details.length ? error : null;
  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <p className="text-sm text-fg-muted">
        {canEdit ? c.editHint : c.readOnlyHint} {c.lastEdit(config.updatedByName ?? '—', fmt.dateTime(config.updatedAt, user?.timeZone ?? ''))}
      </p>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={ALERT_ERROR}>
          <p>{localizeApiMessage(error.message)}</p>
          {conflict && (
            <ul className="mt-1 list-disc pl-5">
              {conflict.details.map((d, i) => (
                <li key={`${d.field ?? ''}-${i}`}>
                  {d.field ? <b>{d.field}</b> : null}
                  {d.field ? ': ' : ''}
                  {d.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {GROUPS.map((g) => (
        <fieldset key={g.id} className="flex flex-col gap-2 rounded-card border border-line p-3">
          <legend className="px-1 text-sm font-semibold text-primary">{groupText(g.id).title}</legend>
          <p className="text-xs text-fg-muted">{groupText(g.id).note}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.fields.map((key) => (
              <Field key={key} label={labelOf(key)} hint={HINT_KEYS.includes(key) ? hintOf(key) : undefined}>
                {key === 'poAgeReference' ? (
                  <Select value={form[key]} disabled={!canEdit} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
                    {PO_AGE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {c.poAge[v]}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    inputMode="decimal"
                    value={form[key]}
                    disabled={!canEdit}
                    aria-invalid={error?.details.some((d) => d.field === key) || undefined}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
        </fieldset>
      ))}
      {canEdit && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={() => { setForm(toForm(config)); setError(null); setNotice(null); }}>
            {c.revert}
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? t.catalog.common.saving : c.submit}
          </Button>
        </div>
      )}
    </form>
  );
}
