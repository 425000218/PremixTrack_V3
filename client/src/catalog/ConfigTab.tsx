// Tab "Cấu hình chung" (F02b, US-ADM-05): 17 tham số cfg_System. Mọi người đã đăng nhập xem được (A5); chỉ người có
// system-config.edit (ADMIN) thấy nút Lưu. Luật (BR-12 thứ tự ngưỡng, BR-12b không làm sai ghi đè của cặp) do server kiểm:
// 400 hiện lỗi từng ô, 409 hiện danh sách cặp cần sửa hoặc xóa ghi đè. Mức cảnh báo của vị thế đổi theo vì vị thế đọc cấu hình mỗi lần tính.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { Field } from './CatalogDialogs';
import { getSystemConfig, saveSystemConfig, type SystemConfig, type SystemConfigInput } from './catalogWriteApi';

type Key = keyof SystemConfigInput;

interface FieldDef {
  key: Key;
  label: string;
  hint?: string;
  /** Ô chọn thay vì ô số. */
  options?: [string, string][];
}

const GROUPS: { title: string; note: string; fields: FieldDef[] }[] = [
  {
    title: 'Ngưỡng cảnh báo tồn (BR-12)',
    note: 'Critical < Warning < Overstock ≤ Overstock NL dùng ít. Cặp có ghi đè riêng xem tab Ngưỡng theo cặp.',
    fields: [
      { key: 'criticalDays', label: 'Critical (ngày)', hint: 'Cũng là số ngày an toàn mặc định (BR-35)' },
      { key: 'warningDays', label: 'Warning (ngày)' },
      { key: 'overstockDays', label: 'Overstock (ngày)' },
      { key: 'overstockDaysLowUsage', label: 'Overstock NL dùng ít (ngày)' },
      { key: 'lowUsageKgPerMonth', label: 'NL dùng ít khi dưới (kg/tháng)' },
    ],
  },
  {
    title: 'Tính tiêu hao',
    note: 'Ngày chuẩn của tháng và cửa sổ tiêu hao thực tế.',
    fields: [
      { key: 'standardMonthDays', label: 'Số ngày chuẩn một tháng (20–31)' },
      { key: 'minActiveDays', label: 'Số ngày chạy máy tối thiểu' },
      { key: 'actualWindowDays', label: 'Cửa sổ tiêu hao thực tế (ngày)', hint: 'Không nhỏ hơn số ngày chạy máy tối thiểu' },
    ],
  },
  {
    title: 'PO trễ hạn nhận (BR-19c)',
    note: 'Ngưỡng tuổi PO và mốc tính tuổi.',
    fields: [
      { key: 'poLateMonths', label: 'PO trễ khi quá (tháng, 1–24)' },
      {
        key: 'poAgeReference',
        label: 'Mốc tính tuổi PO',
        options: [
          ['SNAPSHOT', 'Ngày chốt đang xem'],
          ['TODAY', 'Hôm nay'],
        ],
      },
    ],
  },
  {
    title: 'Lượng giao hàng (BR-36a)',
    note: 'Dùng khi cặp không có định mức hoặc N riêng.',
    fields: [
      { key: 'deliveryDays', label: 'N chung (ngày tiêu hao mỗi lần giao, 1–365)' },
      { key: 'bulkDeliveryKg', label: 'Lượng mặc định một lần giao hàng xá (kg)' },
    ],
  },
  {
    title: 'Cờ cảnh báo tồn (BR-49 → BR-51)',
    note: 'Mặc định đã chốt: 60 ngày, 20 ngày, 30%.',
    fields: [
      { key: 'unusedStockDays', label: 'Tồn không phát sinh từ (ngày)' },
      { key: 'reorderCoverDays', label: 'Bao phủ gợi ý đặt lại (ngày)' },
      { key: 'usageDeviationPct', label: 'Lệch tiêu hao so với nhu cầu (%)' },
    ],
  },
  {
    title: 'Dữ liệu cũ và điều chuyển (BR-48, BR-44)',
    note: 'Chỉ hiển thị cảnh báo, không đổi mức.',
    fields: [
      { key: 'staleDataDays', label: 'Dữ liệu cũ khi quá (ngày)', hint: 'Mặc định 2 vì Chủ nhật không có file' },
      { key: 'transitAlertDays', label: 'TO đi đường lâu từ (ngày, 1–365)' },
    ],
  },
];

const ALL_KEYS = GROUPS.flatMap((g) => g.fields.map((f) => f.key));

function toForm(c: SystemConfig): Record<Key, string> {
  return Object.fromEntries(ALL_KEYS.map((k) => [k, String(c[k])])) as Record<Key, string>;
}

function formatInstant(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function ConfigTab({ onChanged }: { onChanged(config: SystemConfig): void }) {
  const { user } = useAuth();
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
        setLoadError(err instanceof ApiError ? err.message : 'Không tải được cấu hình chung');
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
      if (form[k].trim() === '' || !Number.isFinite(n)) return setError({ message: `Ô "${labelOf(k)}" phải là số`, details: [] });
      input[k] = n;
    }
    setBusy(true);
    try {
      const saved = await saveSystemConfig(input as unknown as SystemConfigInput);
      setConfig(saved);
      setForm(toForm(saved));
      onChanged(saved);
      setNotice('Đã lưu cấu hình chung. Mức cảnh báo ở bảng Vị thế đổi theo ngay.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status !== 401) setError({ message: err.message, details: err.details });
      } else {
        setError({ message: 'Không lưu được', details: [] });
      }
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
        <span>{loadError}</span>
        <button type="button" className={BUTTON} onClick={load}>
          Thử lại
        </button>
      </div>
    );
  }
  if (!config || !form) return <p className="text-sm text-slate-500">Đang tải…</p>;

  const conflict = error?.details.length ? error : null;
  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {canEdit ? 'Sửa rồi bấm Lưu.' : 'Chỉ xem: bạn không có quyền sửa cấu hình chung (chỉ ADMIN).'} Lần sửa gần nhất: {config.updatedByName ?? '—'}, {formatInstant(config.updatedAt)}.
      </p>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={ALERT_ERROR}>
          <p>{error.message}</p>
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
        <fieldset key={g.title} className="flex flex-col gap-2 rounded border border-slate-200 p-3 dark:border-slate-800">
          <legend className="px-1 text-sm font-semibold">{g.title}</legend>
          <p className="text-xs text-slate-500 dark:text-slate-400">{g.note}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.fields.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                {f.options ? (
                  <select className={INPUT} value={form[f.key]} disabled={!canEdit} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                    {f.options.map(([v, text]) => (
                      <option key={v} value={v}>
                        {text}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={INPUT}
                    inputMode="decimal"
                    value={form[f.key]}
                    disabled={!canEdit}
                    aria-invalid={error?.details.some((d) => d.field === f.key) || undefined}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </div>
        </fieldset>
      ))}
      {canEdit && (
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BUTTON} disabled={busy} onClick={() => { setForm(toForm(config)); setError(null); setNotice(null); }}>
            Hoàn lại
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu cấu hình'}
          </button>
        </div>
      )}
    </form>
  );
}

function labelOf(key: Key): string {
  for (const g of GROUPS) for (const f of g.fields) if (f.key === key) return f.label;
  return key;
}
