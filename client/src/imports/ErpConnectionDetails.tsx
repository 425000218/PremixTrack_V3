// B3b (AC-SUP-04.27, .28, .31, .40: cột X-Request-Id): mục gập "Chi tiết kết nối": địa chỉ gốc của nguồn ERP và nhật ký lời gọi của lần chạy vừa xong.
// Chỉ hiện khi server TRẢ `connection` (server chỉ trả cho người đủ quyền cấu hình); giao diện không tự quyết quyền. Không có khóa, header.
import { useI18n } from '../i18n';
import { useImportFormat } from './importUi';
import type { ErpConnection } from './importsApi';

export function ErpConnectionDetails({ connection }: { connection: ErpConnection }) {
  const { t } = useI18n();
  const { num } = useImportFormat();
  const c = t.imports.daily.erp.connection;
  return (
    <details className="rounded-card border border-line bg-surface" data-testid="erp-connection">
      <summary className="flex cursor-pointer items-center px-3 py-2 text-sm font-semibold max-md:min-h-10">{c.title}</summary>
      <div className="flex flex-col gap-2 border-t border-line p-3 text-xs">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-fg-muted">{c.source}</dt>
          <dd className="font-medium">
            {connection.label} <span className="text-fg-muted">({connection.sourceId})</span>
          </dd>
          <dt className="text-fg-muted">{c.baseUrl}</dt>
          <dd className="break-all font-mono">{connection.baseUrl}</dd>
          <dt className="text-fg-muted">{c.zeroTrust}</dt>
          <dd className="font-medium" data-testid="erp-zero-trust">
            {connection.zeroTrust ? c.yes : c.no}
          </dd>
        </dl>
        <p className="text-fg-muted">{c.callsHint(num(connection.calls.length))}</p>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-max text-left">
            <thead className="bg-primary-tint text-primary">
              <tr>
                {(['method', 'path', 'status', 'ms', 'size', 'requestId', 'sha256'] as const).map((h) => (
                  <th key={h} scope="col" className="px-2 py-1.5 font-semibold">
                    {c.col[h]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {connection.calls.map((r, i) => (
                <tr key={`${r.path}-${i}`} className="border-t border-line align-top">
                  <td className="px-2 py-1.5 font-medium">{r.method}</td>
                  <td className="max-w-[28rem] break-all px-2 py-1.5 font-mono">{r.path}</td>
                  <td className="px-2 py-1.5 text-right">{r.status}</td>
                  <td className="px-2 py-1.5 text-right">{num(r.ms)}</td>
                  <td className="px-2 py-1.5 text-right">{num(r.size)}</td>
                  {/* Mã đầy đủ (AC-SUP-04.40): đặt cạnh nhật ký của ERP thấy cùng một lần gọi. */}
                  <td className="whitespace-nowrap px-2 py-1.5 font-mono" data-testid="erp-call-request-id">
                    {r.requestId || '—'}
                  </td>
                  <td className="px-2 py-1.5 font-mono" title={r.sha256}>
                    {r.sha256 ? `${r.sha256.slice(0, 12)}…` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}
