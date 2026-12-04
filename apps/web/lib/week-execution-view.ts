import type { OccasionSummaryPayload } from '@/lib/journey-api';
import { formatWeekRange } from '@/lib/week-screen';

export type ExecutionLegendPart = {
  key: string;
  count: number;
  label: string;
};

export type ExecutionView = {
  scopeLine: string;
  headline: string;
  subline: string;
  legend: ExecutionLegendPart[];
  notApplicableNote: string | null;
  segments: { key: string; count: number }[];
  totalForBar: number;
  accessibleSummary: string;
};

function plural(one: string, many: string, n: number): string {
  return n === 1 ? one : many;
}

export function occasionSummaryScopeLine(data: OccasionSummaryPayload): string {
  const range = formatWeekRange(data.weekStart, data.weekEnd);
  if (data.scope === 'plan') return `Semana del ${range}. Solo este plan.`;
  return `Semana del ${range}. Todos los planes.`;
}

export function buildExecutionView(data: OccasionSummaryPayload): ExecutionView {
  const scopeLine = occasionSummaryScopeLine(data);
  const headline = `${data.done} de ${data.totalCounted} acciones realizadas`;
  const subline = data.done === 1 ? 'Acción realizada esta semana' : 'Acciones realizadas esta semana';

  const legend: ExecutionLegendPart[] = [];
  if (data.done > 0) legend.push({ key: 'done', count: data.done, label: plural('realizada', 'realizadas', data.done) });
  if (data.skipped > 0) legend.push({ key: 'skipped', count: data.skipped, label: plural('omitida', 'omitidas', data.skipped) });
  if (data.noInformation > 0) {
    legend.push({
      key: 'noInformation',
      count: data.noInformation,
      label: plural('sin registro', 'sin registro', data.noInformation),
    });
  }
  if (data.dueUnmarked > 0) {
    legend.push({
      key: 'dueUnmarked',
      count: data.dueUnmarked,
      label: plural('pendiente', 'pendientes', data.dueUnmarked),
    });
  }
  if (data.upcoming > 0) {
    legend.push({
      key: 'upcoming',
      count: data.upcoming,
      label: plural('futura', 'futuras', data.upcoming),
    });
  }

  const notApplicableNote = data.notApplicable > 0
    ? `No aplica: ${data.notApplicable}. No entra en el total.`
    : null;

  const segments = [
    { key: 'done', count: data.done },
    { key: 'skipped', count: data.skipped },
    { key: 'noInformation', count: data.noInformation },
    { key: 'dueUnmarked', count: data.dueUnmarked },
    { key: 'upcoming', count: data.upcoming },
  ].filter((row) => row.count > 0);

  const totalForBar = segments.reduce((sum, row) => sum + row.count, 0);
  const legendText = legend.map((part) => `${part.count} ${part.label}`).join(' · ');
  const accessibleSummary = [scopeLine, headline, legendText, notApplicableNote].filter(Boolean).join('. ');

  return {
    scopeLine,
    headline,
    subline,
    legend,
    notApplicableNote,
    segments,
    totalForBar,
    accessibleSummary,
  };
}
