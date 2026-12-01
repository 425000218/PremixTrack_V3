// Nối liveResource.ts (thuần) với trình duyệt và React.
import { useCallback, useSyncExternalStore } from 'react';
import type { LiveResource, PollEnv } from './liveResource';

export const browserPollEnv: PollEnv = {
  now: () => Date.now(),
  every(ms, tick) {
    const id = window.setInterval(tick, ms);
    return () => window.clearInterval(id);
  },
  isHidden: () => document.visibilityState === 'hidden',
  onVisible(handler) {
    const listener = () => {
      if (document.visibilityState === 'visible') handler();
    };
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  },
};

/** `enabled` = false (chưa đăng nhập, thiếu quyền): không đăng ký nên không gọi API, trả null. */
export function useLiveResource<T>(resource: LiveResource<T>, enabled: boolean): T | null {
  const subscribe = useCallback((listener: () => void) => (enabled ? resource.subscribe(listener) : () => undefined), [resource, enabled]);
  const data = useSyncExternalStore(subscribe, resource.getData);
  return enabled ? data : null;
}
