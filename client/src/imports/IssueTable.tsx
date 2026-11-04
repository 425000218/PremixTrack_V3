// Bảng lỗi của một lần xem trước (plan TASK-B04 F14): dùng bảng chung (Tất cả/50/20/10, sắp xếp, tìm, lọc theo sheet).
// Khác các danh sách khác: mảng lỗi đã nằm trọn trong phản hồi xem trước (không lưu CSDL), nên lọc, sắp xếp, cắt trang
// làm ngay ở trình duyệt thay vì gọi API.
import { useMemo, useState } from 'react';
import type { PageMeta } from '../api/client';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';

import type { RowIssue } from './importsApi';

type IssueRow = RowIssue & { key: number };

/** So sánh để sắp xếp: chuỗi theo tiếng Việt, số theo giá trị; ô trống xếp cuối. */
function compare(a: IssueRow, b: IssueRow, key: string): number {
  const va = a[key as keyof RowIssue];
  const vb = b[key as keyof RowIssue];
  if (va === undefined || vb === undefined) return va === vb ? 0 : va === undefined ? 1 : -1;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  return String(va).localeCompare(String(vb), 'vi');
}

export function IssueTable({ issues }: { issues: RowIssue[] }) {
  const { t } = useI18n();
  const columns: Column<IssueRow>[] = [
    { key: 'sheet', label: t.imports.issues.sheet, sortKey: 'sheet', render: (r) => r.sheet },
    { key: 'row', label: t.imports.issues.row, sortKey: 'row', render: (r) => r.row ?? '—', className: 'text-right' },
    { key: 'column', label: t.imports.issues.column, sortKey: 'column', render: (r) => r.column ?? '—' },
    { key: 'message', label: t.imports.issues.error, render: (r) => r.message, className: 'whitespace-normal min-w-64' },
  ];
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, pageSize: '20' });
  const [sheet, setSheet] = useState('');
  const sheets = useMemo(() => [...new Set(issues.map((i) => i.sheet))].sort(), [issues]);

  const { rows, meta } = useMemo(() => {
    const term = query.search.trim().toLowerCase();
    let list: IssueRow[] = issues.map((i, key) => ({ ...i, key }));
    if (sheet) list = list.filter((i) => i.sheet === sheet);
    if (term) list = list.filter((i) => [i.sheet, i.column ?? '', i.message, String(i.row ?? '')].some((v) => v.toLowerCase().includes(term)));
    if (query.sort) {
      const dir = query.order === 'desc' ? -1 : 1;
      list = [...list].sort((a, b) => dir * compare(a, b, query.sort!));
    }
    const size = query.pageSize === 'all' ? Math.max(list.length, 1) : Number(query.pageSize);
    const totalPages = list.length === 0 ? 0 : Math.ceil(list.length / size);
    const page = Math.min(query.page, Math.max(totalPages, 1));
    const meta: PageMeta = {
      page,
      pageSize: query.pageSize === 'all' ? 'all' : size,
      totalItems: list.length,
      totalPages,
    };
    return { rows: list.slice((page - 1) * size, page * size), meta };
  }, [issues, query, sheet]);

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.key}
      meta={meta}
      query={{ ...query, page: meta.page }}
      onQueryChange={setQuery}
      searchPlaceholder={t.imports.issues.searchPlaceholder}
      emptyText={t.imports.issues.empty}
      filters={
        <Field label={t.imports.issues.sheet}>
          {(c) => (
            <Select
              {...c}
              className="w-auto"
              value={sheet}
              onChange={(e) => {
                setSheet(e.target.value);
                setQuery((q) => ({ ...q, page: 1 }));
              }}
            >
              <option value="">{t.imports.common.all}</option>
              {sheets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}
        </Field>
      }
    />
  );
}
