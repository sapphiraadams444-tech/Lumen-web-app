/**
 * Registers the service worker in production builds (it makes the app installable and lets it
 * open with no connection). Development serves fresh files, so no worker is registered there.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* unsupported or blocked: the app still works online */
    });
  });
}
