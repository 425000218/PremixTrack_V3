// Hai nút tròn nhỏ về đầu / cuối trang (AC-LAY-09.x), gắn MỘT lần trong AppLayout nên trang nào cũng có, cả chế độ toàn màn hình.
// Đặt sát thanh cuộn dọc (cạnh phải khung nhìn), khoảng 60% chiều cao. Chọn cách "chỉ hiện khi đang cuộn": nút hiện mờ (0,35) lúc người dùng cuộn rồi mờ hẳn
// sau vài giây đứng yên, để không che nút hành động / cột cuối của bảng khi đọc; rê chuột hoặc focus vào nút thì rõ hẳn và giữ nguyên.
// Chỉ hiện khi trang cao hơn khung nhìn; ở đầu thì ẩn nút lên, ở cuối thì ẩn nút xuống (stickyLogic.jumpState). Không tự lấy focus.
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { FOCUS_RING } from '../ui/styles';
import { JUMP_IDLE_MS, jumpState, jumpTarget, type JumpState } from '../ui/stickyLogic';

const BUTTON = `pointer-events-auto flex size-9 items-center justify-center rounded-pill border border-line-strong bg-surface text-fg shadow-card transition-opacity duration-200 hover:bg-surface-muted max-md:size-10 ${FOCUS_RING}`;

const HIDDEN: JumpState = { scrollable: false, showUp: false, showDown: false };

export function ScrollJumpButtons() {
  const { t } = useI18n();
  const [state, setState] = useState<JumpState>(HIDDEN);
  const [awake, setAwake] = useState(false);
  const [held, setHeld] = useState(false); // rê chuột / focus trong cụm nút
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const read = () => {
      const root = document.documentElement;
      setState(jumpState(window.scrollY, root.scrollHeight, root.clientHeight));
    };
    const onScroll = () => {
      read();
      setAwake(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setAwake(false), JUMP_IDLE_MS);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', read);
    // Nội dung đổi chiều cao (nạp dữ liệu, đổi tab) mà không cuộn: đọc lại để biết trang có còn cuộn được không.
    const ro = new ResizeObserver(read);
    ro.observe(document.body);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', read);
      ro.disconnect();
      window.clearTimeout(timer.current);
    };
  }, []);

  const go = (direction: 'up' | 'down') => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: jumpTarget(direction, root.scrollHeight, root.clientHeight), behavior: reduce ? 'auto' : 'smooth' });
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
