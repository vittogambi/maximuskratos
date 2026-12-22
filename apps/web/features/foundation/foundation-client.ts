import { fetchAuthed, refreshAccessOnce } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';

export type FoundationSaveKind =
  | 'loading'
  | 'pending'
  | 'saving'
  | 'saved'
  | 'offline'
  | 'error'
  | 'session'
  | 'conflict';

export function saveStatusLabel(kind: FoundationSaveKind, hasUnsaved = false): string {
  if (kind === 'loading') return 'Cargando tu progreso';
  if (kind === 'saving') return 'Guardando';
  if (kind === 'session') return 'Sesión expirada';
  if (kind === 'conflict') return 'Conflicto de edición';
  if (kind === 'offline') return 'Sin conexión';
  if (kind === 'error') return 'No se pudo guardar';
  if (kind === 'pending' || hasUnsaved) return 'Cambios pendientes de guardar';
  if (kind === 'saved') return 'Guardado';
  return 'Cargando tu progreso';
}

export function foundationUserMessage(
  status: number,
  raw?: string,
): { kind: FoundationSaveKind; text: string } {
  const technical = looksTechnical(raw);
  if (status === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return {
      kind: 'offline',
      text: 'Sin conexión. Conservamos tus cambios aquí hasta que puedas guardar.',
    };
  }
  if (status === 401 || /token/i.test(raw ?? '') || /unauthor/i.test(raw ?? '')) {
    return {
      kind: 'session',
      text: 'Tu sesión ha expirado. Inicia sesión nuevamente para seguir guardando tu semana.',
    };
  }
  if (status === 409) {
    return {
      kind: 'conflict',
      text: 'El borrador cambió en otra sesión. Revisa las diferencias antes de continuar.',
    };
  }
  if (status >= 500) {
    return {
      kind: 'error',
      text: 'El servidor no pudo guardar ahora. Inténtalo de nuevo en un momento.',
    };
  }
  if (technical || !raw?.trim()) {
    return {
      kind: 'error',
      text: 'No se pudo guardar el borrador.',
    };
  }
  return { kind: 'error', text: raw.trim() };
}

export function looksTechnical(raw?: string): boolean {
  if (!raw) return true;
  return /invalid access token|missing access token|unauthorized|forbidden|scheduleDoc|placement|jwt|token expired|econnrefused/i.test(
    raw,
  );
}

export async function foundationFetch(
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: Record<string, unknown> }> {
  let token = getAccessToken();
  if (!token) {
    token = await refreshAccessOnce();
  }
  if (!token) {
    return { status: 401, body: { message: 'SESSION' } };
  }
  try {
    const response = await fetchAuthed(token, `/api/v1${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const method = (init?.method ?? 'GET').toUpperCase();
    if (response.ok && method !== 'GET' && method !== 'HEAD') {
      const { invalidateMemberSectionCache } = await import('@/lib/member-section-cache');
      invalidateMemberSectionCache();
    }
    return { status: response.status, body };
  } catch {
    return { status: 0, body: {} };
  }
}
