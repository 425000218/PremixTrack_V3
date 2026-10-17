// Khung hộp thoại dùng chung (nền mờ, tiêu đề, nút đóng bằng Esc). Nội dung, nút do màn hình truyền vào.
import { useEffect, useId, type ReactNode } from 'react';

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/40 px-4 py-6">
      <div
        className={`flex max-h-full w-full ${wide ? 'max-w-lg' : 'max-w-sm'} flex-col gap-4 overflow-y-auto rounded-lg border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900`}
      >
        <h2 id={titleId} className="font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
