// Màn hình "Nhật ký" (M09, F01c, US-ADM-03): chỉ đọc — lọc người, hành động, đối tượng, kết quả, khoảng ngày; tìm; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10; xem chi tiết theo khóa BR-53. KHÔNG có nút sửa hoặc xóa nhật ký (AC-ADM-03.3).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiGet, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { AuditDetail } from './AuditDetail';
import * as api from './auditApi';
import type { AuditLogEntry } from './auditApi';

interface UserOption {
  userId: number;
  username: string;
  fullName: string;
}

export function AuditPage() {
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const formatTime = (iso: string) => fmt.dateTime(iso, user?.timeZone ?? '');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'occurredAt', order: 'desc' });
  const [userId, setUserId] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [result, setResult] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [rows, setRows] = useState<AuditLogEntry[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Gõ ô hành động, đối tượng: chờ 400 ms rồi mới lọc để không gọi API từng phím.
  const [debounced, setDebounced] = useState({ action: '', entityType: '' });
  useEffect(() => {
    const timer = setTimeout(() => setDebounced({ action: action.trim(), entityType: entityType.trim() }), 400);
    return () => clearTimeout(timer);
  }, [action, entityType]);

  // Ô chọn người dùng: dùng danh sách tài khoản (ADMIN có user.view); thiếu thì ô lọc người chỉ còn tìm theo tên.
  useEffect(() => {
    apiGet<UserOption[]>('/users?pageSize=all&sort=username').then(
      (res) => setUsers(res.data),
      () => setUsers([]),
    );
  }, []);

  const invalidRange = fromDate !== '' && toDate !== '' && toDate < fromDate;
  const queryString = useMemo(
    () =>
      toQueryString(query, {
        userId: userId || undefined,
        action: debounced.action || undefined,
        entityType: debounced.entityType || undefined,
        result: result || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
    [query, userId, debounced, result, fromDate, toDate],
  );

  const showError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
    setError(err instanceof ApiError ? err.message : tRef.current.audit.loadFailed);
  }, []);

  useEffect(() => {
    if (invalidRange) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .listAuditLogs(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) showError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, invalidRange, reloadKey, showError]);

  const back = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const columns: Column<AuditLogEntry>[] = [
    { key: 'occurredAt', label: t.audit.col.occurredAt, sortKey: 'occurredAt', render: (e) => <span className="whitespace-nowrap">{formatTime(e.occurredAt)}</span> },
    { key: 'username', label: t.audit.col.username, sortKey: 'username', render: (e) => e.username ?? <span className="text-slate-500 dark:text-slate-400">{t.audit.unknownUser}</span> },
    { key: 'ipAddress', label: t.audit.col.ip, render: (e) => e.ipAddress ?? '—' },
    { key: 'action', label: t.audit.col.action, sortKey: 'action', render: (e) => <code className="text-xs">{e.action}</code> },
    {
      key: 'entityType',
      label: t.audit.col.entityType,
      sortKey: 'entityType',
      render: (e) =>
        e.entityType ? (
          <div>
            {e.entityType}
            {e.entityKey && <div className="max-w-48 truncate text-xs text-slate-500 dark:text-slate-400" title={e.entityKey}>{e.entityKey}</div>}
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'result',
      label: t.audit.col.result,
      sortKey: 'result',
      render: (e) => (
        <span
          className={`rounded px-2 py-0.5 text-xs ${
            e.result === 'SUCCESS' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300'
          }`}
        >
          {e.result === 'SUCCESS' ? t.audit.success : t.audit.failure}
        </span>
      ),
    },
    {
      key: 'detail',
      label: t.audit.col.detail,
      render: (e) =>
        e.detail ? (
          <button type="button" className={BUTTON} onClick={() => setSelected(e)}>
            {t.audit.view}
          </button>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
  ];

  const field = (label: string, input: React.ReactNode) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {input}
    </label>
  );

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{t.audit.title}</h1>

      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.audit.retry}
          </button>
        </div>
      )}
      {invalidRange && (
        <p role="alert" className={ALERT_ERROR}>
          {t.audit.invalidRange}
        </p>
      )}

      <div className={`${CARD} p-4`}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(e) => e.auditId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={t.audit.searchPlaceholder}
          emptyText={error ? t.audit.loadFailed : t.audit.empty}
          filters={
            <>
              {field(
                t.audit.filter.user,
                <select className={`${INPUT} w-auto`} value={userId} onChange={(e) => back(setUserId)(e.target.value)}>
                  <option value="">{t.audit.filter.all}</option>
                  {users.map((u) => (
                    <option key={u.userId} value={u.userId}>
                      {u.username}
                    </option>
                  ))}
                </select>,
              )}
              {field(t.audit.filter.action, <input className={`${INPUT} w-36`} value={action} placeholder={t.audit.filter.actionPlaceholder} onChange={(e) => back(setAction)(e.target.value)} />)}
              {field(t.audit.filter.entityType, <input className={`${INPUT} w-36`} value={entityType} placeholder={t.audit.filter.entityPlaceholder} onChange={(e) => back(setEntityType)(e.target.value)} />)}
              {field(
                t.audit.filter.result,
                <select className={`${INPUT} w-auto`} value={result} onChange={(e) => back(setResult)(e.target.value)}>
                  <option value="">{t.audit.filter.all}</option>
                  <option value="SUCCESS">{t.audit.success}</option>
                  <option value="FAILURE">{t.audit.failure}</option>
                </select>,
              )}
              {field(t.audit.filter.from, <input className={`${INPUT} w-auto`} type="date" value={fromDate} onChange={(e) => back(setFromDate)(e.target.value)} />)}
              {field(t.audit.filter.to, <input className={`${INPUT} w-auto`} type="date" value={toDate} onChange={(e) => back(setToDate)(e.target.value)} />)}
            </>
          }
        />
      </div>

      {selected && (
        <Dialog title={t.audit.dialogTitle(selected.action)} onClose={() => setSelected(null)} wide>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatTime(selected.occurredAt)} · {selected.username ?? t.audit.unknownUser} · {selected.entityType ?? '—'} {selected.entityKey ?? ''}
          </p>
          <AuditDetail detail={selected.detail} />
          <div className="flex justify-end">
            <button type="button" className={BUTTON} onClick={() => setSelected(null)}>
              {t.audit.close}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
