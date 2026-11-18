// Hộp thoại xác nhận trước khi tạo đề nghị mua từ tab Gợi ý (F08, AC-SUP-07.5): tóm tắt số dòng, tổng kg, nhóm theo nhà máy và NCC,
// danh sách các dòng sẽ gửi. Chỉ nút "Xác nhận tạo" mới gọi onConfirm (API tạo nằm ở màn hình gọi); "Hủy" và Esc không gọi gì.
// Chữ qua t, số qua fmt (US-ALL-04).
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { summarizeCreate, type SummaryLine } from './createSummary';

export function ConfirmCreateDialog({ lines, busy, onCancel, onConfirm }: { lines: SummaryLine[]; busy: boolean; onCancel(): void; onConfirm(): void }) {
  const { t, fmt } = useI18n();
  const c = t.purchaseRequests.suggestions.confirm;
  const s = summarizeCreate(lines);
  const kg = (v: number) => `${fmt.dec(v, 3)} kg`;
  return (
    <Dialog title={c.title} onClose={busy ? () => undefined : onCancel} wide>
      <div className="flex flex-col gap-3 text-sm">
        <p>{c.summary(fmt.int(s.lineCount), kg(s.totalKg))}</p>
        <div>
          <h3 className="mb-1 font-semibold">{c.byFactory}</h3>
          <ul className="flex flex-col gap-0.5">
            {s.byFactory.map((g) => (
              <li key={g.key}>{c.groupLine(g.key ?? '', fmt.int(g.lineCount), kg(g.totalKg))}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">{c.bySupplier}</h3>
          <ul className="flex flex-col gap-0.5">
            {s.bySupplier.map((g) => (
              <li key={g.key ?? ''}>{c.groupLine(g.key ?? c.noSupplier, fmt.int(g.lineCount), kg(g.totalKg))}</li>
            ))}
          </ul>
        </div>
        <div className="max-h-56 overflow-y-auto rounded-card border border-line">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-primary-tint text-primary">
              <tr>
                <th className="px-2 py-1 font-semibold">{c.colFactory}</th>
                <th className="px-2 py-1 font-semibold">{c.colMaterial}</th>
                <th className="px-2 py-1 text-right font-semibold">{c.colKg}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={`${l.factoryCode}|${l.materialCode}`} className="border-t border-line">
                  <td className="px-2 py-1">{l.factoryCode}</td>
                  <td className="px-2 py-1">
                    <span className="font-mono">{l.materialCode}</span> {l.materialName}
                  </td>
                  <td className="px-2 py-1 text-right">{fmt.dec(l.qtyKg, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-fg-muted">{c.note}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={onCancel} disabled={busy}>{c.cancel}</Button>
          <Button variant="primary" loading={busy} onClick={onConfirm}>{busy ? t.purchaseRequests.suggestions.creating : c.confirm}</Button>
        </div>
      </div>
    </Dialog>
  );
}
