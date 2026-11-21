// Khung chi tiết hiện ở cuối trang sau một bảng dài (AC-SUP-08.4): bấm nút trong bảng mà khung nằm ngoài khung nhìn thì người dùng
// thấy "nút không chạy". Hook này cuộn tới khung, chuyển focus vào tiêu đề (cần tabIndex={-1}) và trả focus về nút đã bấm khi đóng.
// Không đụng tới Dialog/Drawer: hai thành phần đó đã tự quản focus (ui/Dialog.tsx, ui/Drawer.tsx).
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { prefersReducedMotion, revealElement } from './revealLogic';

export interface RevealOnOpen<T extends HTMLElement> {
  /** Gắn vào tiêu đề của khung (phải có `tabIndex={-1}`). */
  targetRef: RefObject<T | null>;
  /** Gọi trong onClick của nút mở, kèm chính nút đó (`e.currentTarget`). Gọi lại khi khung đang mở thì cuộn lại. */
  request(opener: HTMLElement): void;
  /** Gọi khi đóng khung: trả focus về nút đã mở (nếu còn trong trang). */
  restore(): void;
}

export function useRevealOnOpen<T extends HTMLElement = HTMLElement>(): RevealOnOpen<T> {
  const targetRef = useRef<T>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [tick, setTick] = useState(0); // đổi sau mỗi lần bấm, kể cả bấm lại đúng dòng đang mở (khi đó khung không mount lại)

  useEffect(() => {
    if (tick > 0) revealElement(targetRef.current, prefersReducedMotion());
  }, [tick]);

  const request = useCallback((opener: HTMLElement) => {
    openerRef.current = opener;
    setTick((n) => n + 1);
  }, []);

  const restore = useCallback(() => {
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener?.isConnected) opener.focus();
  }, []);

  return { targetRef, request, restore };
}
