/** Browser wording differs across Chromium, Firefox and Safari. */
export function isPageLoadFailure(error: unknown): boolean {
  return error instanceof Error && /dynamically imported module|Importing a module script failed|Loading (?:CSS )?chunk|Unable to preload CSS|error loading dynamically imported/i.test(error.message);
}

/** Give an available app update time to install its page files before a manual retry. */
export async function refreshAppShell(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cleanup = () => {};
  try {
    await Promise.race([
      (async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) return;
        await registration.update();
        const worker = registration.installing || registration.waiting;
        if (!worker || worker.state === 'activated' || worker.state === 'redundant') return;
        await new Promise<void>((resolve) => {
          const changed = () => { if (worker.state === 'activated' || worker.state === 'redundant') resolve(); };
          worker.addEventListener('statechange', changed);
          cleanup = () => worker.removeEventListener('statechange', changed);
          changed();
        });
      })(),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, 8000); }),
    ]);
  } catch { /* A failed update must not prevent the learner's explicit reload. */ }
  finally { clearTimeout(timer); cleanup(); }
}
