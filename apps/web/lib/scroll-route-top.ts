/** Reset document and member main scroll after forward navigation. */
export function scrollRouteTop(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  const main = document.querySelector('.mk-app-content, .admin-main');
  if (main instanceof HTMLElement) main.scrollTop = 0;
}