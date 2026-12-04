/**
 * Converts low-level browser network/abort errors into clear, recoverable Spanish copy
 * while preserving the technical error in the console for diagnosis.
 */
export function friendlyNetworkError(
  err: unknown,
  fallback = 'No pudimos completar la operación. Inténtalo nuevamente.',
): string {
  if (err instanceof DOMException && err.name === 'AbortError') {
    console.warn('[mk-network] Request aborted:', err);
    return 'La operación tardó demasiado. Revisa tu conexión e inténtalo nuevamente.';
  }
  if (err instanceof TypeError) {
    const raw = err.message ?? '';
    if (/failed to fetch|load failed|networkerror|network request failed|fetch/i.test(raw)) {
      console.warn('[mk-network] Fetch failed:', err);
      return 'Sin conexión con el servidor. Revisa tu red e inténtalo nuevamente.';
    }
  }
  if (err instanceof Error) {
    const raw = err.message ?? '';
    if (/failed to fetch|load failed|networkerror|network request failed/i.test(raw)) {
      console.warn('[mk-network] Network error:', err);
      return 'Sin conexión con el servidor. Revisa tu red e inténtalo nuevamente.';
    }
    if (raw.trim()) return raw;
  }
  return fallback;
}
