import type { DeclaredResponseItem, DeclaredResponsesPayload } from '@/lib/api';
import type { DailyReflectionDto } from '@/lib/life/life-records-api';

export type DeclaredFinding = {
  territory: string;
  label: string;
  answered: number;
  samples: Array<{ prompt: string; answer: string; answeredAt: string }>;
};

const TERRITORY_LABEL: Record<string, string> = {
  MENTALIDAD: 'Mentalidad',
  RELACIONES: 'Relaciones',
  FINANZAS: 'Finanzas',
  SALUD_FISICA: 'Salud física',
};

function declaredAnswer(item: DeclaredResponseItem): string | null {
  if (item.skipped || item.exceptionKind) return null;
  if (item.freeText?.trim()) return item.freeText.trim();
  if (item.selectedLabels.length > 0) return item.selectedLabels.join(', ');
  return null;
}

export function presentDeclaredSample(prompt: string, answer: string): { question: string; answer: string } {
  const question = prompt.split(/\s+(?:1\s*[=:]|1\.)/)[0]?.trim() || prompt;
  if (/^[1-5]$/.test(answer) && /(?:1\s*[=:]|1\.)/.test(prompt) && /\b5\b/.test(prompt)) {
    return { question, answer: `${answer} de 5` };
  }
  return { question, answer };
}

export function personalStatementsFromDeclared(
  payload: DeclaredResponsesPayload | null,
): Array<{ prompt: string; answer: string; answeredAt: string }> {
  if (!payload) return [];
  const statements: Array<{ prompt: string; answer: string; answeredAt: string }> = [];
  for (const module of payload.modules) {
    for (const item of module.items) {
      if (item.territory) continue;
      const answer = declaredAnswer(item);
      if (!answer || item.selectedLabels.length > 0) continue;
      statements.push({ prompt: item.promptEs, answer, answeredAt: item.answeredAt });
    }
  }
  return statements;
}

export function findingsFromDeclared(payload: DeclaredResponsesPayload | null): DeclaredFinding[] {
  if (!payload) return [];
  const grouped = new Map<string, DeclaredFinding>();
  for (const module of payload.modules) {
    for (const item of module.items) {
      const territory = item.territory?.toUpperCase();
      if (!territory || !TERRITORY_LABEL[territory]) continue;
      const answer = declaredAnswer(item);
      if (!answer) continue;
      const current = grouped.get(territory) ?? {
        territory,
        label: TERRITORY_LABEL[territory],
        answered: 0,
        samples: [],
      };
      current.answered += 1;
      if (current.samples.length < 2) {
        current.samples.push({
          prompt: item.promptEs,
          answer,
          answeredAt: item.answeredAt,
        });
      }
      grouped.set(territory, current);
    }
  }
  return ['MENTALIDAD', 'RELACIONES', 'FINANZAS', 'SALUD_FISICA']
    .map((territory) => grouped.get(territory))
    .filter((row): row is DeclaredFinding => Boolean(row));
}

export function reflectionsByTerritory(rows: DailyReflectionDto[]): DailyReflectionDto[] {
  return rows
    .filter((row) => Boolean(row.note?.trim()))
    .sort((a, b) => b.day.localeCompare(a.day) || b.updatedAt.localeCompare(a.updatedAt));
}
