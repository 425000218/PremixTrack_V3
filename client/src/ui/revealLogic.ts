// Phần thuần (không import React) của useRevealOnOpen, để test ở server/ import được mà không cần thư viện của client.

/** Cuộn tới `el` rồi focus vào nó. Giảm chuyển động (`prefers-reduced-motion`) → nhảy thẳng, không cuộn mượt. */
export function revealElement(el: HTMLElement | null, reduceMotion: boolean): void {
  if (!el) return;
  el.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true }); // đã cuộn ở trên; không để focus ngắt cuộn mượt
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
