// Hai nút tròn nhỏ về đầu / cuối trang (AC-LAY-09.x), gắn MỘT lần trong AppLayout nên trang nào cũng có, cả chế độ toàn màn hình.
// Đặt sát thanh cuộn dọc (cạnh phải khung nhìn), khoảng 60% chiều cao. Chọn cách "chỉ hiện khi đang cuộn": nút hiện mờ (0,35) lúc người dùng cuộn rồi mờ hẳn
// sau vài giây đứng yên, để không che nút hành động / cột cuối của bảng khi đọc; rê chuột hoặc focus vào nút thì rõ hẳn và giữ nguyên.
// Chỉ hiện khi có vùng cuộn được; ở đầu thì ẩn nút lên, ở cuối thì ẩn nút xuống (stickyLogic.jumpState). Không tự lấy focus.
// Vùng được cuộn (stickyLogic.pickScrollTarget): từ 768px trang cuộn trong <main data-app-scroll> (không cuộn cửa sổ); trang cuộn được thì nút cuộn trang,
// trang vừa màn hình mà bảng dài thì nút cuộn khung bảng (`[data-table-frame]`); dưới 768px cuộn cửa sổ như cũ.
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { FOCUS_RING } from '../ui/styles';
import { JUMP_IDLE_MS, jumpState, jumpTarget, pickScrollTarget, type JumpState } from '../ui/stickyLogic';

const BUTTON = `pointer-events-auto flex size-9 items-center justify-center rounded-pill border border-line-strong bg-surface text-fg shadow-card transition-opacity duration-200 hover:bg-surface-muted max-md:size-10 ${FOCUS_RING}`;

const HIDDEN: JumpState = { scrollable: false, showUp: false, showDown: false };

/** Vùng cuộn đang áp dụng: khung nội dung (từ 768px), các khung bảng, hoặc cửa sổ (dưới 768px); `null` = không vùng nào cuộn được. */
function currentTarget(): { top: number; height: number; client: number; scrollTo(top: number, behavior: ScrollBehavior): void } | null {
  const page = document.querySelector<HTMLElement>('[data-app-scroll]');
  const pageScrolls = !!page && getComputedStyle(page).overflowY !== 'visible';
  const root = document.documentElement;
  const candidates: HTMLElement[] = pageScrolls ? [page, ...document.querySelectorAll<HTMLElement>('[data-app-scroll] [data-table-frame]')] : [root];
  const at = pickScrollTarget(candidates.map((el) => el.scrollHeight - el.clientHeight));
  if (at < 0) return null;
  const el = candidates[at];
  if (el === root) return { top: window.scrollY, height: root.scrollHeight, client: root.clientHeight, scrollTo: (top, behavior) => window.scrollTo({ top, behavior }) };
  return { top: el.scrollTop, height: el.scrollHeight, client: el.clientHeight, scrollTo: (top, behavior) => el.scrollTo({ top, behavior }) };
}

export function ScrollJumpButtons() {
  const { t } = useI18n();
  const [state, setState] = useState<JumpState>(HIDDEN);
  const [awake, setAwake] = useState(false);
  const [held, setHeld] = useState(false); // rê chuột / focus trong cụm nút
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const read = () => {
      const target = currentTarget();
      setState(target ? jumpState(target.top, target.height, target.client) : HIDDEN);
    };
    // Sự kiện scroll không nổi bọt nên bắt ở giai đoạn capture: nghe được cửa sổ, khung nội dung và khung bảng bằng một listener.
    const onScroll = () => {
      read();
      setAwake(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setAwake(false), JUMP_IDLE_MS);
    };
    read();
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', read);
    // Nội dung đổi chiều cao (nạp dữ liệu, đổi tab) mà không cuộn: đọc lại để biết trang có còn cuộn được không.
    const ro = new ResizeObserver(read);
    ro.observe(document.body);
    const page = document.querySelector('[data-app-scroll]');
    if (page) ro.observe(page);
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', read);
      ro.disconnect();
      window.clearTimeout(timer.current);
    };
  }, []);

  const go = (direction: 'up' | 'down') => {
    const target = currentTarget();
    if (!target) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollTo(jumpTarget(direction, target.height, target.client), reduce ? 'auto' : 'smooth');
  };

  if (!state.scrollable) return null;
  const shown = awake || held;
  const opacity = shown ? (held ? 'opacity-100' : 'opacity-35') : 'opacity-0';
  return (
    <div
      className="pointer-events-none fixed right-1.5 top-[60%] z-30 flex -translate-y-1/2 flex-col gap-2"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {state.showUp && (
        <button type="button" aria-label={t.layout.scrollJump.top} title={t.layout.scrollJump.top} tabIndex={shown ? 0 : -1} onClick={() => go('up')} className={`${BUTTON} ${opacity} ${shown ? '' : 'pointer-events-none'}`}>
          <ArrowUp className="size-4" aria-hidden="true" />
        </button>
      )}
      {state.showDown && (
        <button type="button" aria-label={t.layout.scrollJump.bottom} title={t.layout.scrollJump.bottom} tabIndex={shown ? 0 : -1} onClick={() => go('down')} className={`${BUTTON} ${opacity} ${shown ? '' : 'pointer-events-none'}`}>
          <ArrowDown className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
