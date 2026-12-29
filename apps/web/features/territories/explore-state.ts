import type { TerritoryCode } from '@/components/member/visuals/MasteryArt';

export type ExploreAction = {
  label: string;
  href: string;
};

export type ExploreKind = 'idle' | 'progress' | 'ready';

export type ExploreTerritory = {
  code: TerritoryCode;
  settled: number;
  required: number;
  kind: ExploreKind;
  status: string;
  href: string;
  access: string;
};

const TERRITORY_ORDER: TerritoryCode[] = ['MENTALIDAD', 'RELACIONES', 'FINANZAS', 'SALUD_FISICA'];

export function territoryExploreAction(
  territory: string,
  settled: number,
  required: number,
): { kind: ExploreKind; status: string; primary: ExploreAction; secondary?: ExploreAction } {
  const ambito = `/ambito/${encodeURIComponent(territory)}`;
  if (settled <= 0) {
    return {
      kind: 'idle',
      status: '',
      primary: { label: 'Explorar', href: ambito },
    };
  }
  if (required > 0 && settled < required) {
    return {
      kind: 'progress',
      status: `${settled} de ${required} preguntas respondidas`,
      primary: { label: 'Continuar', href: ambito },
    };
  }
  return {
    kind: 'ready',
    status: 'Exploración completada',
    primary: { label: 'Ver descubrimientos', href: ambito },
  };
}

export function buildExploreTerritories(
  stats: Map<string, { coverage: { settled: number; required: number } }>,
): ExploreTerritory[] {
  return TERRITORY_ORDER.map((code) => {
    const row = stats.get(code);
    const settled = row?.coverage.settled ?? 0;
    const required = row?.coverage.required ?? 0;
    const action = territoryExploreAction(code, settled, required);
    const access =
      action.kind === 'idle' ? 'Explorar' : action.kind === 'progress' ? 'Continuar' : 'Ver descubrimientos';
    return {
      code,
      settled,
      required,
      kind: action.kind,
      status: action.status,
      href: action.primary.href,
      access,
    };
  });
}

export function pickContinueTerritory(rows: ExploreTerritory[]): ExploreTerritory | null {
  const inProgress = rows.filter((row) => row.kind === 'progress');
  if (inProgress.length !== 1) return null;
  return inProgress[0] ?? null;
}
