import { fetchAuthed } from '@/lib/api';

export type CalendarExportPreview = {
  weekStart: string;
  weekMode: 'REALIZED' | 'VIRTUAL' | 'FORECAST' | 'ABSENT';
  lifeCount: number;
  planCount: number;
  omittedLifeClock: number;
  omittedPlanClock: number;
  previewOnly: boolean;
  emptyReason: 'preview' | 'none' | null;
};

export async function fetchCalendarExportPreview(
  token: string,
  weekStart: string,
): Promise<{ ok: true; preview: CalendarExportPreview } | { ok: false; message: string }> {
  const res = await fetchAuthed(
    token,
    `/api/v1/life/calendar-export/preview?weekStart=${encodeURIComponent(weekStart)}`,
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: body.message ?? 'No se pudo leer esta semana.' };
  }
  return { ok: true, preview: (await res.json()) as CalendarExportPreview };
}

export async function downloadCalendarExport(
  token: string,
  input: { weekStart: string; life: boolean; plans: boolean; generic: boolean },
): Promise<{ ok: true; fileName: string } | { ok: false; message: string }> {
  const params = new URLSearchParams({
    weekStart: input.weekStart,
    life: input.life ? '1' : '0',
    plans: input.plans ? '1' : '0',
    generic: input.generic ? '1' : '0',
  });
  const res = await fetchAuthed(token, `/api/v1/life/calendar-export?${params.toString()}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: body.message ?? 'No se pudo generar el calendario.' };
  }
  const blob = await res.blob();
  if (blob.size < 1) return { ok: false, message: 'El archivo llegó vacío. Vuelve a intentarlo.' };
  const fileName = `mk-semana-${input.weekStart}.ics`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, fileName };
}
