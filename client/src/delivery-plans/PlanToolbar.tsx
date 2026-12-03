// Thanh lọc và hành động của Kế hoạch giao (AC-DEL-03.31 → .34, bản mẫu chủ dự án duyệt 03/12/2026). Từ 640px LUÔN MỘT HÀNG, không xuống dòng:
// thiếu chỗ thì thu gọn theo bậc, chọn bằng số đo thật (ResizeObserver, scrollWidth so clientWidth) nên đúng cả khi mở hay thu gọn thanh bên.
// Dưới 640px giữ cách cũ (FilterCard: ô lọc sau nút "Bộ lọc (n)"). Chỉ trình bày: giá trị lọc, nháp và hộp hỏi bỏ thay đổi nằm ở trang,
// nên đổi bậc (ô lọc đổi chỗ) không mất giá trị đã chọn.
import { CalendarDays, CalendarRange, Camera, FileSpreadsheet, Lightbulb, ListFilter, Plus, Save, Search, Table2, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Factory, Material } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { useMediaQuery } from '../layout/useMediaQuery';
import { Button } from '../ui/Button';
import { DateInput } from '../ui/DateInput';
import { Field, Input, Select } from '../ui/Field';
import { FilterCard } from '../ui/FilterCard';
import { countActiveFilters } from '../ui/filterCount';
import { CARD, INPUT } from '../ui/styles';
import { Tabs } from '../ui/Tabs';
import type { ViewMode } from './planCalendar';
import type { DeliveryState } from './planView';
import { chipKeys, moreFilterCount, nextLevel, type FilterKey, type SupplierOption, type ToolbarLevel } from './toolbarLogic';
import { IconButton, Popover, SupplierCombo, toolbarControl } from './toolbarParts';

const MODE_ICON = { week: CalendarDays, month: CalendarRange, table: Table2 } as const;
const ICON = { 'aria-hidden': true, focusable: false, strokeWidth: 1.8, className: 'size-4.5 shrink-0' } as const;

export interface PlanToolbarProps {
  className?: string;
  tabsPrefix: string;
  mode: ViewMode;
  onMode(mode: ViewMode): void;
  weekStart: string;
  weekReady: boolean;
  onShiftWeek(days: number): void;
  onPickWeek(iso: string): void;
  search: string;
  onSearch(value: string): void;
  factoryId: string;
  materialId: string;
  supplierId: string;
  delivery: DeliveryState | '';
  factories: Factory[];
  materials: Material[];
  supplierOptions: SupplierOption[];
  supplierLabel: string;
  onFactory(id: string): void;
  onMaterial(id: string): void;
  onSupplier(id: string): void;
  onDelivery(value: DeliveryState | ''): void;
  /** Nút "← Quay lại Vị thế" khi vào từ chi tiết cặp. */
  back?: { label: string; onClick(): void };
  /** Có quyền sửa và không ở chế độ Tháng: Đề xuất, Thêm dòng, Lưu mới hiện. */
  canWrite: boolean;
  editable: boolean;
  suggesting: boolean;
  onSuggest(): void;
  onAdd(): void;
  excelDisabled: boolean;
  onExcel(): void;
  snapDisabled: boolean;
  snapSent: number;
  onSnapshot(): void;
  saving: boolean;
  changed: number;
  onSave(): void;
}

/**
 * Bậc thu gọn của thanh: đổi bề rộng, chữ trên thanh (`contentKey`) hay font thì thử lại từ bậc 0 rồi tăng tới khi hết tràn, tất cả trước khi
 * trình duyệt vẽ (useLayoutEffect) nên không nháy. Đang mở hộp nổi thì giữ nguyên bậc để hộp không bị gỡ giữa chừng.
 */
function useToolbarLevel(contentKey: string, frozen: boolean, phone: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [fonts, setFonts] = useState(false);
  const signature = `${width}|${fonts}|${contentKey}`;
  const [fit, setFit] = useState<{ signature: string; level: ToolbarLevel }>({ signature, level: 0 });
  if (!frozen && fit.signature !== signature) setFit({ signature, level: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    let alive = true;
    document.fonts?.ready.then(() => alive && setFonts(true));
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [phone]); // điện thoại không vẽ thanh này nên phải gắn lại khi đổi qua lại

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const level = nextLevel(fit.level, el.scrollWidth, el.clientWidth);
    if (level !== fit.level) setFit({ signature: fit.signature, level });
  });

  return { ref, level: fit.level };
}

export function PlanToolbar(p: PlanToolbarProps) {
  const { t, fmt } = useI18n();
  const dp = t.deliveryPlans;
  const c = dp.toolbar;
  const phone = useMediaQuery('(max-width: 639.98px)');
  const [moreOpen, setMoreOpen] = useState(false);
  const [comboOpen, setComboOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);

  const saveText = p.saving ? dp.saving : p.changed > 0 ? c.saveWithCount(fmt.int(p.changed)) : c.save;
  const sentBadge = p.snapSent > 0 ? `✓${fmt.int(p.snapSent)}` : undefined;
  const filters = { factoryId: p.factoryId, supplierId: p.supplierId, materialId: p.materialId, delivery: p.delivery };
  const factoryCode = p.factories.find((f) => String(f.factoryId) === p.factoryId)?.factoryCode ?? '';
  const materialCode = p.materials.find((m) => String(m.materialId) === p.materialId)?.materialCode ?? '';
  const contentKey = JSON.stringify([phone, dp.title, c.more, factoryCode, p.supplierId && p.supplierLabel, saveText, p.back?.label, p.canWrite, sentBadge, moreFilterCount(filters, 0)]);
  const { ref, level } = useToolbarLevel(contentKey, moreOpen || comboOpen, phone);

  const compact = !phone && level === 3;

  const tabs = (iconOnly: boolean) => (
    <Tabs
      idPrefix={p.tabsPrefix}
      label={dp.calendar.modeGroup}
      tone="solid"
      tabs={(['week', 'month', 'table'] as const).map((id) => {
        const Icon = MODE_ICON[id];
        return {
          id,
          title: iconOnly ? dp.calendar[id] : undefined,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <Icon {...ICON} />
              <span className={iconOnly ? 'sr-only' : 'whitespace-nowrap'}>{dp.calendar[id]}</span>
            </span>
          ),
        };
      })}
      active={p.mode}
      onChange={(next) => next !== p.mode && p.onMode(next)}
    />
  );

  const week = (
    <div className={`flex items-center ${phone ? 'gap-1' : 'gap-0.5'} ${phone ? 'min-w-0 flex-1' : 'shrink-0'}`}>
      <Button className={phone ? '' : 'px-2.5!'} aria-label={dp.filter.prevWeek} title={dp.filter.prevWeek} disabled={!p.weekReady} onClick={() => p.onShiftWeek(-7)}>
        ‹
      </Button>
      <span title={dp.filter.weekStart} className={phone ? 'min-w-0 flex-1' : 'w-32'}>
        <DateInput aria-label={dp.filter.weekStart} inputClassName="max-sm:pl-1.5 max-sm:pr-7! max-sm:text-[13px]" value={p.weekStart} onChange={(v) => v && p.onPickWeek(v)} />
      </span>
      <Button className={phone ? '' : 'px-2.5!'} aria-label={dp.filter.nextWeek} title={dp.filter.nextWeek} disabled={!p.weekReady} onClick={() => p.onShiftWeek(7)}>
        ›
      </Button>
    </div>
  );

  const factoryOptions = p.factories.map((f) => (
    <option key={f.factoryId} value={f.factoryId}>
      {f.factoryCode}
    </option>
  ));
  const materialOptions = p.materials.map((m) => (
    <option key={m.materialId} value={m.materialId}>
      {m.materialCode}
    </option>
  ));
  const deliveryOptions = (['none', 'partial', 'full'] as const).map((v) => (
    <option key={v} value={v}>
      {dp.filter.deliveryOption[v]}
    </option>
  ));

  /** Ô chọn có nhãn phía trên: dùng trong "Lọc thêm" và khối lọc điện thoại. */
  const labeled = (label: string, value: string, onChange: (v: string) => void, options: ReactNode) => (
    <Field label={label}>
      {(f) => (
        <Select {...f} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.common.table.all}</option>
          {options}
        </Select>
      )}
    </Field>
  );
  const factoryField = labeled(dp.filter.factory, p.factoryId, p.onFactory, factoryOptions);
  const materialField = labeled(dp.filter.material, p.materialId, p.onMaterial, materialOptions);
  const deliveryField = labeled(dp.filter.delivery, p.delivery, (v) => p.onDelivery(v as DeliveryState | ''), deliveryOptions);
  const combo = (inline: boolean) => (
    <SupplierCombo inline={inline} options={p.supplierOptions} value={p.supplierId} valueLabel={p.supplierLabel} onChange={p.onSupplier} onOpenChange={setComboOpen} />
  );

  const actions = (
    <>
      {p.back && (
        <Button aria-label={p.back.label} title={p.back.label} className="shrink-0 whitespace-nowrap" onClick={p.back.onClick}>
          {!phone && level >= 2 ? '←' : p.back.label}
        </Button>
      )}
      {/* Quyền xem là đủ cho Chụp lịch và Xuất Excel (AC-DEL-03.19). */}
      <IconButton
        showText={phone}
        label={dp.snap.button}
        description={p.snapSent > 0 ? `${dp.snap.buttonTitle}. ${dp.snap.sentCount(fmt.int(p.snapSent))}` : dp.snap.buttonTitle}
        icon={<Camera {...ICON} />}
        badge={sentBadge}
        disabled={p.snapDisabled}
        onClick={p.onSnapshot}
      />
      <IconButton showText={phone} label={dp.xlsx.button} description={dp.xlsx.title} icon={<FileSpreadsheet {...ICON} />} disabled={p.excelDisabled} onClick={p.onExcel} />
      {p.canWrite && (
        <>
          {!phone && <span aria-hidden="true" className="w-px shrink-0 self-stretch bg-line" />}
          <IconButton
            showText={phone}
            label={p.suggesting ? dp.suggesting : dp.suggest}
            description={`${dp.suggestTitle}. ${dp.suggestScope}`}
            icon={<Lightbulb {...ICON} />}
            disabled={!p.editable || p.suggesting}
            onClick={p.onSuggest}
          />
          <IconButton showText={phone} label={dp.addLine} description={dp.dialog.title} icon={<Plus {...ICON} />} disabled={!p.editable} onClick={p.onAdd} />
          {/* Bậc 3: chỉ biểu tượng và số ô chưa lưu; tên đầy đủ vẫn ở aria-label, title. */}
          <Button
            variant="primary"
            className="shrink-0 gap-1.5 whitespace-nowrap px-3!"
            aria-label={saveText}
            title={compact ? saveText : undefined}
            disabled={!p.editable || p.changed === 0 || p.saving}
            onClick={p.onSave}
          >
            <Save {...ICON} />
            {!compact ? saveText : p.changed > 0 ? fmt.int(p.changed) : null}
          </Button>
        </>
      )}
    </>
  );

  const searchInput = (extra: string) => (
    <Input type="search" aria-label={dp.filter.search} placeholder={dp.filter.searchPlaceholder} value={p.search} onChange={(e) => p.onSearch(e.target.value)} className={extra} />
  );

  if (phone) {
    return (
      <FilterCard
        label={dp.filter.bar}
        className={p.className}
        toggleLabel={t.common.table.filters(fmt.int(countActiveFilters({ ...filters, search: p.search })))}
        leading={tabs(false)}
        search={week}
        actions={actions}
      >
        {factoryField}
        <div className="flex flex-col gap-1">{combo(true)}</div>
        {materialField}
        {deliveryField}
        <Field label={dp.filter.search}>{(f) => <Input {...f} type="search" placeholder={dp.filter.searchPlaceholder} value={p.search} onChange={(e) => p.onSearch(e.target.value)} />}</Field>
      </FilterCard>
    );
  }

  const count = moreFilterCount(filters, level);
  const chipText: Record<FilterKey, string> = {
    factory: `${dp.filter.factory}: ${factoryCode}`,
    supplier: `${dp.filter.supplier}: ${p.supplierLabel}`,
    material: `${dp.filter.material}: ${materialCode}`,
    delivery: `${dp.filter.delivery}: ${p.delivery ? dp.filter.deliveryOption[p.delivery] : ''}`,
  };
  const clear: Record<FilterKey, () => void> = {
    factory: () => p.onFactory(''),
    supplier: () => p.onSupplier(''),
    material: () => p.onMaterial(''),
    delivery: () => p.onDelivery(''),
  };
  const chips = chipKeys(filters, level);

  return (
    <section aria-label={dp.filter.bar} className={`${CARD} flex flex-col gap-2 p-2 ${p.className ?? ''}`}>
      {/* `data-level` để đo trên trình duyệt; bậc 3 mới cho cuộn ngang (khung quá hẹp cho cả bậc 2), không bao giờ xuống hàng. */}
      <div ref={ref} data-toolbar data-level={level} className={`filter-bar relative flex flex-nowrap items-center gap-1.5 [&_input]:py-1.5 [&_select]:py-1.5 ${level === 3 ? 'overflow-x-auto' : ''}`}>
        <div className="shrink-0">{tabs(level >= 2)}</div>
        {week}
        {/* Ô tìm cạnh ô ngày, lấp chỗ trống; tối thiểu 220px để đọc đủ chữ gợi ý, thiếu thì thanh lên bậc. */}
        <div className={`relative flex-1 ${level === 3 ? 'min-w-28' : 'min-w-55'}`}>
          <Search {...ICON} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-muted" />
          {searchInput('pl-8!')}
        </div>
        {level === 0 && (
          <>
            <select aria-label={dp.filter.factory} title={dp.filter.factory} value={p.factoryId} onChange={(e) => p.onFactory(e.target.value)} className={`${INPUT} w-auto! shrink-0 ${p.factoryId ? 'border-primary! bg-primary-tint! font-medium text-primary!' : ''}`}>
              <option value="">{dp.filter.factory}</option>
              {factoryOptions}
            </select>
            {combo(false)}
          </>
        )}
        <button ref={moreButton} type="button" aria-haspopup="dialog" aria-expanded={moreOpen} aria-label={count > 0 ? `${c.more} (${fmt.int(count)})` : c.more} title={compact ? c.more : undefined} onClick={() => setMoreOpen((o) => !o)} className={toolbarControl(count > 0)}>
          <ListFilter {...ICON} />
          {!compact && <span className="whitespace-nowrap">{c.more}</span>}
          {count > 0 && <span className="rounded-chip bg-primary px-1.5 text-xs font-bold text-primary-fg tabular-nums">{fmt.int(count)}</span>}
          <span aria-hidden="true" className="text-xs">
            ▾
          </span>
        </button>
        {level < 2 && <span aria-hidden="true" className="w-px shrink-0 self-stretch bg-line" />}
        {actions}
      </div>
      {moreOpen && (
        <Popover
          anchor={moreButton}
          width={288}
          label={c.more}
          onClose={() => {
            setMoreOpen(false);
            setComboOpen(false);
          }}
        >
          {level >= 1 && (
            <div className="flex flex-col gap-2 border-b border-line pb-2">
              {factoryField}
              <span className="font-medium">{dp.filter.supplier}</span>
              {combo(true)}
            </div>
          )}
          {materialField}
          {deliveryField}
        </Popover>
      )}
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((key) => (
            <li key={key} className="inline-flex items-center gap-1 rounded-chip border border-primary bg-primary-tint py-0.5 pr-1 pl-2 text-xs font-medium text-primary">
              {chipText[key]}
              <button type="button" aria-label={c.removeFilter(chipText[key])} title={c.removeFilter(chipText[key])} onClick={clear[key]} className="relative inline-flex size-5 items-center justify-center rounded-chip hover:bg-surface max-md:size-8">
                <X aria-hidden="true" focusable="false" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
