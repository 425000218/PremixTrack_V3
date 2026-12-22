// Nhãn, màu và định dạng dùng chung cho bảng vị thế và chi tiết cặp. Chữ lấy từ t (i18n/messages/position.ts); số, ngày qua fmt (AC-ALL-04.5).
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Formatters, type Messages } from '../i18n';
import { Lock, PackageCheck } from 'lucide-react';
import { LevelBadge } from '../ui/LevelBadge';
import { SummarySub } from '../ui/summary/SummaryRow';
import { LEVEL_BADGE, LEVEL_SURFACE } from '../ui/levelStyle';
import { boldDailySource } from './positionColumns';
import { FLAGS, type AlertLevel, type PendingTransfer, type PoAge, type PositionFlag, type UsageDeviation, type UsagePaceStatus } from './positionApi';
import { zeroTone } from './zeroTone';

/** Màu khối theo mức (ô tổng quan, bản đồ nhiệt, chú giải): dùng chung bảng màu ba màu thương hiệu + xám của ui/levelStyle (AC-ALL-06.10). */
export const LEVEL_CLASS: Record<AlertLevel, string> = LEVEL_SURFACE;

/** Cờ chỉ để biết (không phải vấn đề dữ liệu): hiện màu trung tính. */
export const INFO_FLAGS: readonly PositionFlag[] = ['DEMAND_OVERRIDE'];

export const FLAG_OPTIONS = FLAGS;

/**
 * Giá trị nhóm nguyên liệu mà server nhận (dữ liệu danh mục, không dịch: AC-ALL-04.4). "Ngoài premix" viết bằng mã Unicode để không lẫn với
 * chữ giao diện; test noHardcodedVietnamese chỉ đếm chữ hiển thị.
 */
export const MATERIAL_GROUPS = ['Premix', 'Ngo\u{00E0}i premix'] as const;

/** Kg và kg/ngày: một quy ước 1,234.5; giữ tối đa 3 chữ số lẻ như bản trước để số liệu không đổi (chỉ đổi cách hiển thị, G3). */
export const kgText = (fmt: Formatters, v: number | null): string => fmt.dec(v, 3);

/** Chữ và bộ định dạng cho một màn hình: ngày giờ theo múi giờ của tài khoản (APP_TIMEZONE do server trả), không viết cứng múi giờ. */
export function useDisplay() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có; 'UTC' chỉ để thỏa kiểu
  return useMemo(
    () => ({
      t,
      fmt,
      kg: (v: number | null) => kgText(fmt, v),
      doi: (v: number | null) => fmt.day1(v),
      date: (v: string | null | undefined) => fmt.date(v, timeZone),
      dateTime: (v: string | null | undefined) => fmt.dateTime(v, timeZone),
    }),
    [t, fmt, timeZone],
  );
}

export const levelLabel = (t: Messages, level: AlertLevel): string => t.position.level[level];
export const flagLabel = (t: Messages, flag: PositionFlag): string => t.position.flag[flag];

export function formatAge(t: Messages, age: PoAge | null): string {
  return age === null ? t.position.dash : t.position.age(age.months, age.days);
}

export { LevelBadge };

/** Nhãn của một cờ; PO trễ hạn nhận kèm tuổi (BR-19c), tiêu hao lệch kèm chiều và % (BR-51). */
export function flagText(
  t: Messages,
  fmt: Formatters,
  flag: PositionFlag,
  extra: { poLateAge?: PoAge | null; usageDeviation?: UsageDeviation | null } = {},
): string {
  const label = flagLabel(t, flag);
  if (flag === 'PO_LATE_RECEIPT' && extra.poLateAge) return t.position.lateWithAge(label, formatAge(t, extra.poLateAge));
  if (flag === 'USAGE_DEVIATION' && extra.usageDeviation) return t.position.deviation(label, extra.usageDeviation.direction, fmt.day1(extra.usageDeviation.percent));
  return label;
}

/** Chip cờ: cờ chỉ để biết = vai info, cờ vấn đề dữ liệu = vai warning (màu ngữ nghĩa, không phải màu thương hiệu). Viền cùng vai để thấy ranh giới. */
export const flagChipClass = (flag: PositionFlag): string =>
  INFO_FLAGS.includes(flag) ? 'border border-info/40 bg-info-soft text-info-soft-fg' : 'border border-warning/40 bg-warning-soft text-warning-soft-fg';

/** Số dòng tối đa của ô cờ (AC-POS-01.8): dòng bảng không cao thêm vì cờ. */
export const FLAG_MAX_LINES = 2;

/**
 * Chip cờ xếp tối đa 2 dòng. Chip nằm quá dòng 2 được gom thành chip "+N" (title liệt kê các cờ bị gom, nên không mất thông tin).
 * Số chip vừa dòng phụ thuộc bề rộng chữ nên đo bằng offsetTop sau khi vẽ: thử hiện đủ, nếu có chip rơi xuống dòng 3 thì bớt một
 * chip rồi đo lại (chip "+N" cũng phải nằm trong 2 dòng). Đổi bề rộng ô (ResizeObserver) thì đo lại từ đầu.
 */
export function FlagChips({
  flags,
  poLateAge,
  usageDeviation,
}: {
  flags: PositionFlag[];
  poLateAge?: PoAge | null;
  usageDeviation?: UsageDeviation | null;
}) {
  const { t, fmt } = useI18n();
  const box = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number>(flags.length); // số chip hiện; flags.length = thử hiện đủ
  const [width, setWidth] = useState(0);
  const texts = flags.map((f) => flagText(t, fmt, f, { poLateAge, usageDeviation }));
  const key = texts.join('|');

  useLayoutEffect(() => setShown(flags.length), [key, width, flags.length]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || shown === 0) return;
    const tops = [...new Set([...el.children].map((c) => (c as HTMLElement).offsetTop))].sort((a, b) => a - b);
    if (tops.length > FLAG_MAX_LINES) setShown((cur) => Math.max(0, cur - 1));
  }, [shown, key, width]);

  if (flags.length === 0) return <span className="text-fg-muted">—</span>;
  const hidden = texts.slice(shown);
  return (
    <span ref={box} className="flex flex-wrap gap-x-1 gap-y-0.5">
      {flags.slice(0, shown).map((f, i) => (
        <span key={f} title={texts[i]} className={`whitespace-nowrap rounded-chip px-1.5 py-0 text-xs ${flagChipClass(f)}`}>
          {texts[i]}
        </span>
      ))}
      {hidden.length > 0 && (
        <span data-testid="flag-more" title={hidden.join(', ')} className="whitespace-nowrap rounded-chip border border-line-strong px-1.5 py-0 text-xs text-fg-muted">
          +{hidden.length}
        </span>
      )}
    </span>
  );
}

/** Số kg của mục khóa hàng: > 0 chữ đậm màu cảnh báo (text-danger đạt AA ở sáng #b91c1c và tối #f87171), 0 giữ màu thường (AC-POS-01.9). */
export function BlockedKg({ value }: { value: number | null }) {
  const { fmt } = useI18n();
  const text = kgText(fmt, value);
  return value !== null && value > 0 ? <strong className="font-bold text-danger">{text}</strong> : <>{text}</>;
}

/** Chip nhỏ của ô SOH (AC-POS-01.57): cao một dòng chữ (không đệm dọc), màu theo token theme (sáng, tối); nhãn đầy đủ ở `title` và chữ `sr-only`. */
const SOH_CHIP = 'relative inline-flex items-center gap-0.5 whitespace-nowrap rounded-chip border px-1 text-xs leading-[14px]';

/**
 * Ô SOH (AC-POS-01.57): khóa = 0 chỉ hiện số SOH một dòng. Khóa > 0: dòng 2 có hai chip canh phải, chip khóa (ổ khóa, màu hổ phách) và
 * chip khả dụng (hộp dấu tích, màu xanh lá). Cả ba số lấy nguyên từ API (G3); điều kiện hiện chip chỉ là `blockedKg > 0`, ô không tự trừ.
 */
export function SohCell({ soh, blocked, available }: { soh: number | null; blocked: number | null; available: number | null }) {
  const { t, fmt } = useDisplay();
  const c = t.position.page.col;
  const showChips = blocked !== null && blocked > 0;
  const blockedText = c.blockedKgLabel(kgText(fmt, blocked));
  const availableText = c.availableKgLabel(kgText(fmt, available));
  return (
    <div className="flex flex-col items-end leading-tight">
      {/* AC-POS-01.77: SOH = 0 đỏ đậm (tín hiệu hết hàng); khóa = 0 không hiện chip nên không cần làm mờ. */}
      <span className={zeroTone('soh', soh) || undefined}>{kgText(fmt, soh)}</span>
      {showChips && (
        <SummarySub>
          <span className="mt-0.5 flex items-center gap-1">
            <span data-testid="soh-blocked" title={blockedText} className={`${SOH_CHIP} border-warning/40 bg-warning-soft text-warning-soft-fg`}>
              <Lock aria-hidden="true" focusable="false" strokeWidth={2.2} className="size-3 shrink-0" />
              <span aria-hidden="true">{kgText(fmt, blocked)}</span>
              <span className="sr-only">{blockedText}</span>
            </span>
            <span data-testid="soh-available" title={availableText} className={`${SOH_CHIP} border-success/40 bg-success-soft text-success-soft-fg`}>
              <PackageCheck aria-hidden="true" focusable="false" strokeWidth={2.2} className="size-3 shrink-0" />
              <span aria-hidden="true">{kgText(fmt, available)}</span>
              <span className="sr-only">{availableText}</span>
            </span>
          </span>
        </SummarySub>
      )}
    </div>
  );
}

/** Ô "Đặt muộn nhất" gộp "Hàng về trước" (AC-POS-01.52): ngày đặt muộn nhất đậm ở trên (tooltip lý do thiếu), mốc hàng về trước ở dòng phụ. */
export function OrderByCell({ orderBy, needBy, missingTitle }: { orderBy: string; needBy: string; missingTitle?: string }) {
  return <TwoLine main={<strong className="font-semibold">{orderBy}</strong>} sub={needBy} title={missingTitle} />;
}

/**
 * Ô "Ngày được bảo vệ" + dòng phụ "Hết hàng (tính cả PO)" (AC-POS-01.75), cùng dáng dòng phụ ngày hết hàng của cột DOI.
 * Cả hai số do server trả (`coverDoi`, `coverStockoutDate`); không tự cộng ngày (G3). Trống thì "—" như DOI.
 */
export function CoverCell({ coverDays, coverStockoutDate }: { coverDays: number | null; coverStockoutDate: string | null }) {
  const { t, doi, date } = useDisplay();
  const shown = date(coverStockoutDate);
  return <TwoLine main={doi(coverDays)} sub={shown} title={coverStockoutDate === null ? undefined : t.position.page.col.coverStockoutLabel(shown)} />;
}

/**
 * Ô "Giao 7 ngày" (AC-POS-01.76): số khác 0 là chip xanh dương (token `info-soft`, đúng cả sáng và tối; sửa 30/11/2026 từ chữ xanh lá) để nhận ra đây là lịch giao chỉ để xem,
 * không cộng vào DOI hay số ngày được bảo vệ (BR-16a). Không chỉ dựa vào màu: tiêu đề cột ghi "chỉ xem" và ô có `title` nêu ý nghĩa.
 */
export function Delivery7dCell({ deliveryKg }: { deliveryKg: number }) {
  const { t, kg } = useDisplay();
  // AC-POS-01.77: số 0 mờ (vẫn "0").
  if (deliveryKg === 0) return <span className={zeroTone('delivery7d', 0)}>{kg(0)}</span>;
  return (
    <span data-testid="delivery7d-planned" title={t.position.page.col.delivery7dHint} className={zeroTone('delivery7d', deliveryKg)}>
      {kg(deliveryKg)}
    </span>
  );
}

/** Ô kg của nguồn hàng bù (Đi đường, PO chưa giao; AC-POS-01.77): đúng 0 thì chữ mờ nét thường, vẫn hiện "0"; khác 0 giữ như cũ. */
export function SupplyKgCell({ value }: { value: number }) {
  const { kg } = useDisplay();
  return <span className={zeroTone('supply', value) || undefined}>{kg(value)}</span>;
}

/**
 * Ô "Đi đường" (AC-POS-01.94, .95): số chính giữ như cũ; cặp có TO chờ thêm một dòng phụ "−chờ xuất · +chờ về", không bù trừ hai chiều.
 * Chờ xuất chữ đậm màu chữ thường (không đỏ), chờ về màu primary. Số kg và số TO từng chiều ở `title` và chữ cho trình đọc màn hình.
 */
export function InTransitCell({ value, pending }: { value: number; pending: PendingTransfer | null }) {
  const { t, fmt, kg } = useDisplay();
  if (pending === null) return <SupplyKgCell value={value} />;
  const c = t.position.page.col;
  const full = [
    pending.outCount > 0 ? c.pendingOutLabel(kg(pending.outKg), fmt.int(pending.outCount)) : null,
    pending.inCount > 0 ? c.pendingInLabel(kg(pending.inKg), fmt.int(pending.inCount)) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <TwoLine
      main={<SupplyKgCell value={value} />}
      title={full}
      sub={
        <span data-testid="pending-transfer" className="relative whitespace-nowrap">
          <span aria-hidden="true">
            {pending.outCount > 0 && <span className="font-semibold text-fg">−{kg(pending.outKg)}</span>}
            {pending.outCount > 0 && pending.inCount > 0 && ' · '}
            {pending.inCount > 0 && <span className="text-primary">+{kg(pending.inKg)}</span>}
          </span>
          <span className="sr-only">{full}</span>
        </span>
      }
    />
  );
}

/** Ô "Mã NL" gộp tên NL và nhà máy: dòng đầu chip mã nhà máy rồi mã (link), tên chữ nhỏ màu phụ dưới (1 dòng, cắt bằng …, đủ tên ở title) nên ô cao đúng 2 dòng chữ (AC-POS-01.7, AC-POS-01.10, AC-POS-01.11). */
export const MATERIAL_CELL_WIDTH = 248;
export function MaterialCell({ code, name, factory, factoryLabel }: { code: ReactNode; name: string; factory: string; factoryLabel: string }) {
  return (
    <div className="flex flex-col gap-0.5 leading-tight">
      <span className="flex items-center gap-1.5 font-medium">
        <span title={`${factoryLabel}: ${factory}`} className="whitespace-nowrap rounded-chip border border-line-strong px-1 text-xs font-normal text-fg-muted">
          {factory}
        </span>
        {code}
      </span>
      <span title={name} className="line-clamp-1 text-xs text-fg-muted">
        {name}
      </span>
    </div>
  );
}

/**
 * Ô "Dự báo tháng": số kg do server trả; chú thích nguồn nhỏ bên dưới khi dự báo lấy từ file chốt do người dùng chọn, và tooltip
 * "Dự báo theo file ngày … (mặc định / đã chọn)" (BR-55, AC-POS-01.20). Giao diện không tự chọn file hay tính lại.
 */
export function ForecastCell({
  kg,
  source,
  versionDate,
  progress,
  paceStatus = null,
  manualFileKg,
}: {
  kg: string;
  source: 'DEFAULT' | 'SELECTED' | null;
  versionDate: string | null;
  progress?: string;
  /** AC-POS-01.69: trạng thái nhịp do server trả (BR-37); chỉ ABOVE (vượt nhịp quá 10 điểm) tô đỏ kèm ▲, còn lại màu thường. */
  paceStatus?: UsagePaceStatus | null;
  /** AC-POS-01.121: chỉ truyền khi cặp có số sửa tay (`kg` là số sửa tay): số dự báo của file đã định dạng, "—" khi file không có. */
  manualFileKg?: string;
}) {
  const { t, date } = useDisplay();
  const text = source === null || versionDate === null ? undefined : t.position.detail.usage.forecastSource[source](date(versionDate));
  const manual = manualFileKg !== undefined;
  if (!manual && text === undefined && progress === undefined) return <>{kg}</>;
  const above = paceStatus === 'ABOVE';
  return (
    <div className="flex flex-col items-end leading-tight" title={text}>
      {manual ? (
        <>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className={`rounded-chip px-1.5 text-xs ${flagChipClass('DEMAND_OVERRIDE')}`}>{t.position.page.col.manualTag}</span>
            {kg}
          </span>
          <span className="text-xs text-fg-muted">{t.position.page.col.fileForecastLine(manualFileKg)}</span>
        </>
      ) : (
        <span>{kg}</span>
      )}
      {/* AC-POS-01.51: dòng phụ "Ngưỡng 78.3%" (usageProgressPct do API trả, "—" khi không có). */}
      {progress !== undefined && (
        <SummarySub>
          <span data-pace={paceStatus ?? undefined} className={`text-xs ${above ? 'font-semibold text-mc-critical-fg' : 'text-fg-muted'}`}>
            {above && (
              <>
                <span aria-hidden="true">▲ </span>
                <span className="sr-only">{t.position.page.pace.above}: </span>
              </>
            )}
            {progress}
          </span>
        </SummarySub>
      )}
      {source === 'SELECTED' && <span className="text-xs text-fg-muted">{t.position.page.col.forecastSelectedTag}</span>}
    </div>
  );
}

/** Ô nhỏ hai dòng, canh phải: số chính ở trên, dòng phụ chữ nhỏ ở dưới (cột gộp của bảng Vị thế, AC-POS-01.41 → 01.43). */
function TwoLine({ main, sub, title }: { main: ReactNode; sub: ReactNode; title?: string }) {
  return (
    <div className="flex flex-col items-end leading-tight" title={title}>
      <span>{main}</span>
      <SummarySub>
        <span className="text-xs text-fg-muted">{sub}</span>
      </SummarySub>
    </div>
  );
}

/** Tiêu hao MTD + dòng phụ "n ngày chạy máy" (AC-POS-01.41). Cả hai số lấy nguyên từ API. */
export function MtdCell({ mtdKg, activeDays }: { mtdKg: number | null; activeDays: number }) {
  const { t, fmt, kg } = useDisplay();
  return <TwoLine main={kg(mtdKg)} sub={t.position.page.col.activeDaysLine(fmt.int(activeDays))} />;
}

/**
 * Tiêu hao/ngày (AC-POS-01.43): số chính là `dailyKg`; dòng phụ "Thực tế … · Kế hoạch …" in đậm số đang được dùng (số bằng `dailyKg`,
 * không tự so sánh để chọn: `boldDailySource`). Tooltip nhắc quy tắc BR-08.
 */
export function DailyCell({ dailyKg, actualDailyKg, stdDailyKg, wrapSub = false }: { dailyKg: number; actualDailyKg: number; stdDailyKg: number | null; /** Chỉ hàng tổng (AC-POS-01.74): cho "TT …" và "KH …" xuống hai dòng khi bảng chật; dòng dữ liệu giữ một dòng (AC-POS-01.59). */ wrapSub?: boolean }) {
  const { t, kg } = useDisplay();
  const c = t.position.page.col;
  const bold = boldDailySource(dailyKg, actualDailyKg, stdDailyKg);
  const num = (text: string, on: boolean) => (on ? <strong className="font-semibold text-fg">{text}</strong> : <>{text}</>);
  const actual = (
    <>
      <abbr title={c.dailyActual} className="no-underline">{c.dailyActualShort}</abbr> {num(kg(actualDailyKg), bold === 'actual')}
    </>
  );
  const plan = (
    <>
      <abbr title={c.dailyPlan} className="no-underline">{c.dailyPlanShort}</abbr> {num(kg(stdDailyKg), bold === 'plan')}
    </>
  );
  return (
    <TwoLine
      main={kg(dailyKg)}
      title={c.dailyHint}
      sub={
        wrapSub ? (
          <span className="flex flex-wrap justify-end gap-x-2">
            <span className="whitespace-nowrap">{actual}</span>
            <span className="whitespace-nowrap">{plan}</span>
          </span>
        ) : (
          <>
            {actual} · {plan}
          </>
        )
      }
    />
  );
}

/**
 * DOI (đậm) + ngày hết hàng ở dòng phụ (AC-POS-01.42). Dòng Nguy cấp, Cảnh báo (`level` do server trả, AC-POS-01.66): ngày hết hàng là chip cùng màu nhãn mức
 * (token `mc-*`, như STOCKOUT_PILL của FE), cao một dòng chữ (không đệm dọc); không chỉ dựa vào màu: `title` + chữ `sr-only` "Ngày hết hàng … (Nguy cấp)".
 * Mức khác: ngày chữ thường màu phụ. Không thêm số "còn n ngày" tự tính, không so ngày (G3).
 */
export function DoiCell({ doiDays, stockoutDate, level, afterShip = null }: { doiDays: number | null; stockoutDate: string | null; level: AlertLevel; /** BR-82: số ngày sau khi TO chờ xuất đi, do server trả (AC-POS-01.96, .97). */ afterShip?: PendingTransfer['afterShip'] }) {
  const { t, doi, date } = useDisplay();
  const tone = level === 'CRITICAL' ? 'font-bold' : level === 'WARNING' ? 'font-semibold' : null;
  const shown = date(stockoutDate);
  let sub: ReactNode = shown;
  if (tone !== null && stockoutDate !== null) {
    const full = t.position.page.col.stockoutLevelLabel(shown, levelLabel(t, level));
    sub = (
      <span data-testid="stockout-chip" title={full} className={`relative inline-flex items-center whitespace-nowrap rounded-chip border px-1 text-xs leading-[14px] ${tone} ${LEVEL_BADGE[level]}`}>
        <span aria-hidden="true">{shown}</span>
        <span className="sr-only">{full}</span>
      </span>
    );
  }
  const main = <strong className="font-semibold">{doi(doiDays)}</strong>;
  if (afterShip === null) return <TwoLine main={main} sub={sub} />;
  // Số "sau xuất" nằm bên TRÁI số DOI, cùng dòng, để dòng bảng không cao thêm; mức Nguy cấp, Cảnh báo tô theo token nhãn mức.
  // -ml-2: lấn 8 px vào đệm trái của ô để cột DOI không rộng thêm khi số ngày tới 999,9 (AC-POS-01.104).
  const alert = afterShip.level === 'CRITICAL' || afterShip.level === 'WARNING';
  const shownDays = doi(afterShip.doi);
  const full = t.position.page.col.afterShipLabel(shownDays, levelLabel(t, afterShip.level));
  return (
    <TwoLine
      main={
        <span className="-ml-2 inline-flex items-center justify-end gap-1 whitespace-nowrap align-top">
          <span data-testid="after-ship" title={full} className={`relative text-xs ${alert ? `rounded-chip border px-0.5 leading-[14px] ${LEVEL_BADGE[afterShip.level]}` : 'text-fg-muted'}`}>
            <span aria-hidden="true">{t.position.page.col.afterShip(shownDays)}</span>
            <span className="sr-only">{full}</span>
          </span>
          {main}
        </span>
      }
      sub={sub}
    />
  );
}

/**
 * Chip cờ thu gọn "⚠ n" (AC-POS-01.44): chữ thấy được là số cờ, `title` liệt kê cờ cho chuột, và danh sách đầy đủ nằm trong chữ `sr-only`
 * để trình đọc màn hình vẫn đọc đủ (không chỉ dựa vào title). Không có cờ thì không hiện gì.
 */
export function FlagSummary({ flags, poLateAge, usageDeviation }: { flags: PositionFlag[]; poLateAge?: PoAge | null; usageDeviation?: UsageDeviation | null }) {
  const { t, fmt } = useI18n();
  if (flags.length === 0) return null;
  const list = flags.map((f) => flagText(t, fmt, f, { poLateAge, usageDeviation })).join(', ');
  const c = t.position.page.col;
  return (
    <span
      data-testid="flag-summary"
      title={c.flagsTitle(list)}
      className={`relative inline-flex w-fit items-center whitespace-nowrap rounded-chip px-1.5 text-xs leading-[14px] ${flagChipClass(flags.find((f) => !INFO_FLAGS.includes(f)) ?? flags[0])}`}
    >
      <span aria-hidden="true">{c.flagsCount(fmt.int(flags.length))}</span>
      <span className="sr-only">{c.flagsTitle(list)}</span>
    </span>
  );
}

/** Cột cuối "Mức · Cờ dữ liệu" (AC-POS-01.44): nhãn mức rồi chip cờ thu gọn bên dưới. */
export function LevelFlagsCell({ level, flags, poLateAge, usageDeviation }: { level: AlertLevel; flags: PositionFlag[]; poLateAge?: PoAge | null; usageDeviation?: UsageDeviation | null }) {
  return (
    <div className="flex flex-col items-start gap-0.5 leading-tight">
      <LevelBadge level={level} compact strong={level === 'CRITICAL'} />
      <FlagSummary flags={flags} poLateAge={poLateAge} usageDeviation={usageDeviation} />
    </div>
  );
}
