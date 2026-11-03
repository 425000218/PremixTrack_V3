// Theo dõi một media query (vd. '(min-width: 768px)') bằng API trình duyệt, không thêm thư viện. Dùng cho điểm gãy 768/1024 của khung (AC-ALL-07.3).
import { useSyncExternalStore } from 'react';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
