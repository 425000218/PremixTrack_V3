// Thông báo dùng chung của khung trang (AC-LAY-06.13 → .22): gắn MỘT lần trong AppLayout.
//   • Thông báo nổi (toast) góc dưới phải: `const toast = useToast(); toast.success('…')` (kết quả thao tác, tự tắt; warn/error ở lại tới khi đóng).
//   • Chuông ở thanh trên: `const notify = useNotify(); notify.upsert({...})` cho cảnh báo quan trọng và việc chưa xong (số chưa xem trên huy hiệu).
// Hai hook trên trả đối tượng ỔN ĐỊNH (không đổi giữa các lần vẽ) nên đặt trong dependency của effect không gây vòng lặp. Chỉ ở bộ nhớ phía client:
// nội dung lưu dạng hàm dịch `(t) => chữ` (đổi ngôn ngữ vẫn đúng) nên không ghi được vào sessionStorage; tải lại trang thì danh sách trống và các màn tự đăng ký lại.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Msg } from '../purchase-requests/heldMessage';
import { markAllSeen, markSeen, removeNotification, upsertNotification, type NotificationItem, type NotificationLevel } from './notificationLogic';
import { addToast, dismissKey, dismissToast, expireToasts, type ToastItem, type ToastKind } from './toastQueue';
import { ToastHost } from './ToastHost';

/** Chữ thường hoặc hàm dịch lúc vẽ. */
export type Text = string | Msg;

export interface ToastPayload {
  text: Text;
  action?: { label: Text; onClick: () => void };
}
export interface ToastOptions {
  key?: string;
  action?: { label: Text; onClick: () => void };
}
export interface Toast {
  success: (text: Text, options?: ToastOptions) => void;
  info: (text: Text, options?: ToastOptions) => void;
  warn: (text: Text, options?: ToastOptions) => void;
  error: (text: Text, options?: ToastOptions) => void;
  dismiss: (key: string) => void;
}

export interface NoticePayload {
  title: Text;
  /** Nguồn: tên màn hình. */
  source: Text;
  /** Danh sách chi tiết mở ra trong chuông (nút "Xem danh sách"). */
  details?: { text: Text; badge?: Text }[];
  /** Liên kết sang màn hình. */
  link?: { label: Text; to: string };
}
export type Notice = NotificationItem<NoticePayload>;
export interface Notify {
  upsert: (item: { key: string; level: NotificationLevel; payload: NoticePayload; signature?: string }) => void;
  remove: (key: string) => void;
  /** Mở bảng chuông và bung mục `key` (nút của thông báo nổi). */
  requestOpen: (key?: string) => void;
}
export interface OpenRequest {
  n: number;
  key?: string;
}
export interface NotifyState {
  items: Notice[];
  mark: (key: string) => void;
  markAll: () => void;
  openRequest: OpenRequest | null;
  clearOpenRequest: () => void;
}

const ToastContext = createContext<Toast | null>(null);
const NotifyContext = createContext<Notify | null>(null);
const NotifyStateContext = createContext<NotifyState | null>(null);

function need<T>(value: T | null, hook: string): T {
  if (value === null) throw new Error(`${hook} must be used inside NotificationProvider`);
  return value;
}
export const useToast = () => need(useContext(ToastContext), 'useToast');
export const useNotify = () => need(useContext(NotifyContext), 'useNotify');
export const useNotifyState = () => need(useContext(NotifyStateContext), 'useNotifyState');

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem<ToastPayload>[]>([]);
  const [items, setItems] = useState<Notice[]>([]);
  const [openRequest, setOpenRequest] = useState<OpenRequest | null>(null);
  const nextId = useRef(1);
  const requestN = useRef(1);
  const held = useRef<Set<number>>(new Set());

  const push = useCallback((kind: ToastKind, text: Text, options?: ToastOptions) => {
    setToasts((prev) => addToast(prev, { key: options?.key, kind, payload: { text, action: options?.action } }, Date.now(), nextId.current++));
  }, []);
  const toast = useMemo<Toast>(
    () => ({
      success: (text, o) => push('success', text, o),
      info: (text, o) => push('info', text, o),
      warn: (text, o) => push('warn', text, o),
      error: (text, o) => push('error', text, o),
      dismiss: (key) => setToasts((prev) => dismissKey(prev, key)),
    }),
    [push],
  );

  const notify = useMemo<Notify>(
    () => ({
      upsert: (item) => setItems((prev) => upsertNotification(prev, item, Date.now())),
      remove: (key) => setItems((prev) => removeNotification(prev, key)),
      requestOpen: (key) => setOpenRequest({ n: requestN.current++, key }),
    }),
    [],
  );
  const mark = useCallback((key: string) => setItems((prev) => markSeen(prev, key)), []);
  const markAll = useCallback(() => setItems((prev) => markAllSeen(prev)), []);
  const clearOpenRequest = useCallback(() => setOpenRequest(null), []);
  const state = useMemo<NotifyState>(() => ({ items, mark, markAll, openRequest, clearOpenRequest }), [items, mark, markAll, openRequest, clearOpenRequest]);

  // Đồng hồ chỉ chạy khi có thông báo tự tắt.
  const timed = toasts.some((x) => x.expiresAt !== null);
  useEffect(() => {
    if (!timed) return;
    const timer = window.setInterval(() => setToasts((prev) => expireToasts(prev, Date.now(), held.current)), 500);
    return () => window.clearInterval(timer);
  }, [timed]);

  const dismiss = useCallback((id: number) => {
    held.current.delete(id);
    setToasts((prev) => dismissToast(prev, id));
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      <NotifyContext.Provider value={notify}>
        <NotifyStateContext.Provider value={state}>
          {children}
          <ToastHost toasts={toasts} held={held.current} onDismiss={dismiss} />
        </NotifyStateContext.Provider>
      </NotifyContext.Provider>
    </ToastContext.Provider>
  );
}
