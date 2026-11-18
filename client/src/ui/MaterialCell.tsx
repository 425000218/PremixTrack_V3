// Ô gộp "nhà máy + mã NL + tên NL" dùng chung cho các bảng ngoài Vị thế (Tồn bị khóa, Điều chuyển; AC-ALL-06.12): dòng trên là chip nhà máy
// (nếu có) + mã, dòng dưới là tên cắt 1 dòng với tooltip đủ tên, nên dòng bảng cao tối đa ~44px. Cùng dáng với MaterialCell của Vị thế.
import type { ReactNode } from 'react';

export const MATERIAL_CELL_WIDTH = 248;

export function MaterialCell({ code, name, factory, factoryLabel }: { code: ReactNode; name: string; factory?: string; factoryLabel?: string }) {
  return (
    <div className="flex flex-col gap-0.5 leading-tight">
      <span className="flex items-center gap-1.5 font-medium">
        {factory && (
          <span title={factoryLabel ? `${factoryLabel}: ${factory}` : factory} className="whitespace-nowrap rounded-chip border border-line-strong px-1 text-xs font-normal text-fg-muted">
            {factory}
          </span>
        )}
        {code}
      </span>
      <span title={name} className="line-clamp-1 text-xs text-fg-muted">
        {name}
      </span>
    </div>
  );
}
