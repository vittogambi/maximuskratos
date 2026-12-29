import type { Reading } from '@/lib/intervention-api';
import type { TemplateActivity } from '@/lib/life/life-types';
import { lineHeadline } from '@/lib/life/present';
import type { TerritoryCode } from '@/components/member/visuals/MasteryArt';

export type TerritoryPlan = { id: string; title: string; stage: string; isFocus: boolean };

export type TerritoryCoverage = {
  settled?: number;
  required?: number;
  pending?: number;
  state?: string;
  exceptions?: { UNKNOWN?: number; NOT_APPLICABLE?: number; DECLINED?: number } | number;
};

export const TERRITORY_INVITATION: Record<TerritoryCode, string> = {
  MENTALIDAD: 'Comprende cómo piensas, sientes y decides.',
  RELACIONES: 'Explora cómo construyes y cuidas tus vínculos.',
  FINANZAS: 'Comprende tu relación con el dinero y tus recursos.',
  SALUD_FISICA: 'Explora cómo cuidas tu cuerpo y tu bienestar físico.',
};

const STAGE_RANK: Record<string, number> = {
  ACTIVE: 0,
  MAINTENANCE: 1,
  PREPARING: 2,
  PAUSED: 3,
  CLOSED: 4,
};

export function exceptionCount(coverage: TerritoryCoverage | undefined, fallback: number): number {
  const raw = coverage?.exceptions;
  if (typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object') {
    return (raw.UNKNOWN ?? 0) + (raw.NOT_APPLICABLE ?? 0) + (raw.DECLINED ?? 0);
  }
  return fallback;
}

export function declaredFromCoverage(coverage: TerritoryCoverage | undefined, exceptions: number): number {
  const settled = coverage?.settled ?? 0;
  return Math.max(0, settled - exceptions);
}

export function explorationProgressCopy(coverage: TerritoryCoverage | undefined, exceptions: number): string {
  const required = coverage?.required ?? 0;
  const settled = coverage?.settled ?? 0;
  const pending = coverage?.pending ?? Math.max(0, required - settled);
  const declared = declaredFromCoverage(coverage, exceptions);
  if (required <= 0) return 'Preguntas para reconocer aspectos de este ámbito, a tu ritmo.';
  if (coverage?.state === 'EXPLORED') {
    return exceptions > 0
      ? `Exploración completada. ${declared} respuestas declaradas y ${exceptions} no disponibles.`
      : 'Exploración completada.';
  }
  if (settled <= 0) return 'Preguntas para reconocer aspectos de este ámbito, a tu ritmo.';
  const pendingCopy = pending === 1 ? '1 pendiente' : `${pending} pendientes`;
  return `${settled} de ${required} preguntas revisadas · ${pendingCopy}`;
}

export function sortPlans(plans: TerritoryPlan[]): TerritoryPlan[] {
  return [...plans].sort((a, b) => {
    const stage = (STAGE_RANK[a.stage] ?? 9) - (STAGE_RANK[b.stage] ?? 9);
    if (stage !== 0) return stage;
    return Number(b.isFocus) - Number(a.isFocus);
  });
}

export function currentPlans(plans: TerritoryPlan[]): TerritoryPlan[] {
  return sortPlans(plans).filter((plan) => plan.stage !== 'CLOSED');
}

export function closedPlans(plans: TerritoryPlan[]): TerritoryPlan[] {
  return sortPlans(plans).filter((plan) => plan.stage === 'CLOSED');
}

export function protagonistPlan(plans: TerritoryPlan[]): TerritoryPlan | null {
  const current = currentPlans(plans);
  return (
    current.find((plan) => plan.stage === 'ACTIVE' && plan.isFocus) ??
    current.find((plan) => plan.stage === 'ACTIVE') ??
    current.find((plan) => plan.stage === 'MAINTENANCE' && plan.isFocus) ??
    current.find((plan) => plan.stage === 'MAINTENANCE') ??
    current.find((plan) => plan.stage === 'PREPARING') ??
    current.find((plan) => plan.stage === 'PAUSED') ??
    null
  );
}

export function vigentePlan(plans: TerritoryPlan[]): TerritoryPlan | null {
  const current = currentPlans(plans);
  return (
    current.find((plan) => (plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE') && plan.isFocus) ??
    current.find((plan) => plan.stage === 'ACTIVE' || plan.stage === 'MAINTENANCE') ??
    null
  );
}

export function splitReadings(readings: Reading[]): { discoveries: Reading[]; pending: Reading[] } {
  const discoveries: Reading[] = [];
  const pending: Reading[] = [];
  for (const reading of readings) {
    if (reading.recognition === 'NOT') continue;
    if (reading.recognition === 'REPRESENTS' || reading.recognition === 'PARTIAL') discoveries.push(reading);
    else pending.push(reading);
  }
  return { discoveries, pending };
}

export function activityKindLabel(activity: TemplateActivity): string {
  if (activity.archivedAt) return 'Archivada';
  return activity.policy?.incorporation === 'ASPIRATIONAL' ? 'Deseo' : 'Incorporada';
}

export function activityFrequency(activity: TemplateActivity): string | null {
  const lines = activity.policy?.schedule.lines ?? [];
  if (lines.length === 0) return null;
  return lines.map((line) => lineHeadline(line)).join(' · ');
}

export function readTerritoryScroll(): number {
  const main = document.querySelector('.mk-app-content');
  if (main instanceof HTMLElement && main.scrollHeight > main.clientHeight + 4) return main.scrollTop;
  return window.scrollY;
}

export function writeTerritoryScroll(top: number): void {
  const main = document.querySelector('.mk-app-content');
  if (main instanceof HTMLElement && main.scrollHeight > main.clientHeight + 4) {
    main.scrollTop = top;
    return;
  }
  window.scrollTo(0, top);
}
