import type { DeclaredResponseItem } from '@/lib/api';
import { SCALE_PROMPTS } from '@/lib/scale-prompts';

const INLINE_ANCHORS = /(?:^|\s)1\s*[=:.]\s*[\s\S]+(?:^|\s)5\s*[=:.]\s*[\s\S]+$/;

/**
 * Presentation-only separation when the catalog stem is known, or when the prompt ends with
 * inline scale anchors (`1 =`, `1:`, `1.` … `5 =` / `5:` / `5.`).
 * Never alters stored text; returns original prompt untouched if separation is uncertain.
 */
export function presentQuestionText(
  promptEs: string,
  isScale5: boolean,
  sourceRef?: string | null,
): { question: string; inlineAnchors: string | null } {
  if (!isScale5) return { question: promptEs, inlineAnchors: null };

  const stem = sourceRef ? SCALE_PROMPTS[sourceRef]?.stem : undefined;
  if (stem && promptEs.startsWith(stem)) {
    const rest = promptEs.slice(stem.length).trim();
    if (rest && INLINE_ANCHORS.test(rest)) {
      return { question: stem, inlineAnchors: rest };
    }
  }

  const match = promptEs.match(/^([\s\S]+?[?.!])\s+(1\s*[=:.]\s*[\s\S]+5\s*[=:.]\s*[\s\S]+)$/);
  if (match && match[1].trim().length >= 12) {
    return { question: match[1].trim(), inlineAnchors: match[2].trim() };
  }
  return { question: promptEs, inlineAnchors: null };
}

export function isFivePointNumericScale(item: DeclaredResponseItem): number | null {
  if (item.exceptionKind || item.skipped) return null;
  if (item.options.length !== 5) return null;
  const values = item.options.map((o) => Number(o.value));
  if (values.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) return null;
  const chosen = item.selectedValues[0] != null ? Number(item.selectedValues[0]) : NaN;
  if (!Number.isInteger(chosen) || chosen < 1 || chosen > 5) return null;
  return chosen;
}

export function scalePointLabel(item: DeclaredResponseItem, value: number): string | null {
  const opt = item.options.find((o) => Number(o.value) === value);
  const label = opt?.label?.trim();
  return label && label !== String(value) ? label : null;
}

export type DeclaredEvidenceParts = {
  raw: string;
  question: string | null;
  answer: string;
};

function declaredLineParts(declared: string): { question: string | null; answer: string } {
  const scale = declared.match(/^En «(.+)» marcaste (\d) de 5\.?$/);
  if (scale) return { question: scale[1], answer: `Marcaste ${scale[2]} de 5.` };
  const choice = declared.match(/^A «(.+)» respondiste «([^»]+)»\.?$/);
  if (choice) return { question: choice[1], answer: `Respondiste «${choice[2]}».` };
  return { question: null, answer: declared };
}

function matchDeclaredItem(question: string, items: DeclaredResponseItem[]): DeclaredResponseItem | null {
  const needle = question.trim();
  if (!needle) return null;
  const exact = items.find((row) => {
    const scaleVal = isFivePointNumericScale(row);
    const { question: q } = presentQuestionText(row.promptEs, scaleVal != null, row.sourceRef);
    return q === needle || row.promptEs === needle;
  });
  if (exact) return exact;
  const prefix = needle.slice(0, 36);
  return items.find((row) => row.promptEs.includes(prefix) || needle.includes(row.promptEs.slice(0, 36))) ?? null;
}

/** Enrich API reading evidence with clean questions and human scale labels when possible. */
export function enrichDeclaredEvidenceLine(
  declared: string,
  items: DeclaredResponseItem[],
): DeclaredEvidenceParts {
  const parts = declaredLineParts(declared);
  const item = parts.question ? matchDeclaredItem(parts.question, items) : null;

  if (item) {
    const scaleVal = isFivePointNumericScale(item);
    const presented = presentQuestionText(item.promptEs, scaleVal != null, item.sourceRef);
    const scaleMatch = parts.answer.match(/^Marcaste (\d) de 5/i);
    if (scaleMatch) {
      const value = Number(scaleMatch[1]);
      const label = scalePointLabel(item, value);
      return {
        raw: declared,
        question: presented.question,
        answer: label ? `${value} de 5 · ${label}` : `${value} de 5 en la escala`,
      };
    }
    return {
      raw: declared,
      question: presented.question,
      answer: parts.answer,
    };
  }

  return { raw: declared, ...parts };
}