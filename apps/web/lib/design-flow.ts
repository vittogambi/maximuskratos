export const TERRITORY_OPTIONS = [
  ['MENTALIDAD', 'Mentalidad'],
  ['FINANZAS', 'Finanzas'],
  ['RELACIONES', 'Relaciones'],
  ['SALUD_FISICA', 'Salud física'],
] as const;

const TERRITORY_CODES = new Set<string>(TERRITORY_OPTIONS.map(([code]) => code));

export type DesignDraftRow = { territory?: string | null };

export function designDraftTerritoryCode(territory: string | null | undefined): string {
  return (territory ?? '').toUpperCase();
}

export function availableDesignTerritoryOptions(drafts: DesignDraftRow[]) {
  const occupied = new Set(
    drafts.map((row) => designDraftTerritoryCode(row.territory)).filter((code) => TERRITORY_CODES.has(code)),
  );
  return TERRITORY_OPTIONS.filter(([code]) => !occupied.has(code));
}

export function territoryLabel(value: string | null | undefined): string {
  return TERRITORY_OPTIONS.find((row) => row[0] === value)?.[1] ?? 'Sin ámbito';
}

export function designSaveError(err: unknown, fallback = 'No se pudo guardar. Lo que escribiste sigue aquí.'): string {
  const message = err instanceof Error ? err.message.trim() : '';
  if (!message || /failed to fetch|networkerror|load failed|^aborted$/i.test(message)) return fallback;
  return message;
}
