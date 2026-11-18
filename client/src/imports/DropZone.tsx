// B1 (AC-SUP-04.5 → .7): vùng kéo thả file Excel bao quanh ô chọn file có sẵn. Sự kiện HTML5 gốc, không thêm thư viện.
// Thả file chạy qua đúng hàm nhận file của tab (như nút chọn file); nút chọn file vẫn dùng được bằng bàn phím.
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { ALERT_ERROR } from '../ui/styles';
import { classifyDrop, hasFiles, type DropRejection } from './dropLogic';

export function DropZone({ multiple, disabled, onFiles, children }: { multiple: boolean; disabled: boolean; onFiles(files: File[]): void; children: ReactNode }) {
  const { t } = useI18n();
  const dz = t.imports.common.drop;
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<DropRejection[]>([]);
  const [busyNote, setBusyNote] = useState(false);
  const depth = useRef(0); // dragenter/leave bắn cả ở phần tử con: đếm để không nhấp nháy

  // Bắt đầu xử lý (nút bận) thì thông báo của lần thả trước không còn đúng nữa.
  useEffect(() => {
    if (disabled) {
      setRejected([]);
      setBusyNote(false);
    }
  }, [disabled]);

  // Thả trượt ra ngoài vùng: trình duyệt sẽ mở file thay trang. Chặn khi trang nạp đang mở (AC-SUP-04.6).
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => {
      if (hasFiles(e.dataTransfer?.types)) e.preventDefault();
    };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);

  function enter(e: DragEvent) {
    if (!hasFiles(e.dataTransfer.types)) return;
    e.preventDefault();
    depth.current += 1;
    setOver(true);
  }
  function leave(e: DragEvent) {
    if (!hasFiles(e.dataTransfer.types)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setOver(false);
  }
  function overZone(e: DragEvent) {
    if (!hasFiles(e.dataTransfer.types)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
  }
  function drop(e: DragEvent) {
    if (!hasFiles(e.dataTransfer.types)) return;
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    setRejected([]);
    setBusyNote(false);
    if (disabled) {
      setBusyNote(true);
      return;
    }
    const { accepted, rejected: bad } = classifyDrop(Array.from(e.dataTransfer.files), multiple);
    setRejected(bad);
    if (accepted.length > 0) onFiles(accepted);
  }

  const reasonText = (r: DropRejection) =>
    r.reason === 'notXlsx' ? dz.notXlsx(r.name) : r.reason === 'tooLarge' ? dz.tooLarge(r.name) : r.reason === 'empty' ? dz.empty(r.name) : dz.tooMany(r.name);

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragEnter={enter}
        onDragLeave={leave}
        onDragOver={overZone}
        onDrop={drop}
        data-dropzone={over ? 'active' : 'idle'}
        className={`flex flex-col gap-2 rounded-card border-2 border-dashed p-3 transition-colors max-md:p-2 ${
          over ? 'border-primary bg-primary-tint' : 'border-line bg-surface'
        }`}
      >
        <p className={`text-sm ${over ? 'font-semibold text-primary' : 'text-fg-muted'}`} aria-live="polite">
          {over ? dz.active : multiple ? dz.hintMulti : dz.hintOne}
        </p>
        {children}
      </div>
      {busyNote && (
        <p role="alert" className={ALERT_ERROR}>
          {dz.busy}
        </p>
      )}
      {rejected.length > 0 && (
        <ul role="alert" className={`${ALERT_ERROR} list-disc pl-5`}>
          {rejected.map((r, i) => (
            <li key={`${r.name}-${i}`}>{reasonText(r)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
