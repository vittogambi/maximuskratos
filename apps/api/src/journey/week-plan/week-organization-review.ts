export type OrganizationResultObservation = 'ACHIEVED' | 'PARTIAL' | 'NOT' | 'UNSURE';

export type PrepareNextChoice = 'CONTINUE' | 'NEW_PRIORITY' | 'DESIGN' | 'PAUSE';

export type OrganizationReview = {
  lived: string | null;
  improved: string | null;
  adjust: string | null;
  resultObservation: OrganizationResultObservation | null;
  prepareNext: PrepareNextChoice | null;
};

const OBSERVATIONS = new Set<OrganizationResultObservation>(['ACHIEVED', 'PARTIAL', 'NOT', 'UNSURE']);
const NEXT = new Set<PrepareNextChoice>(['CONTINUE', 'NEW_PRIORITY', 'DESIGN', 'PAUSE']);

export function parseOrganizationReview(value: unknown): OrganizationReview {
  if (!value || typeof value !== 'object') {
    throw new Error('ORGANIZATION_REVIEW_INVALID');
  }
  const row = value as Record<string, unknown>;
  const trim = (key: string, max: number): string | null => {
    const v = row[key];
    if (v === null || v === undefined || v === '') return null;
    if (typeof v !== 'string') throw new Error('ORGANIZATION_REVIEW_INVALID');
    const t = v.trim();
    if (!t) return null;
    if (t.length > max) throw new Error('ORGANIZATION_REVIEW_INVALID');
    return t;
  };
  const resultObservation = row.resultObservation;
  const prepareNext = row.prepareNext;
  if (resultObservation !== null && resultObservation !== undefined) {
    if (typeof resultObservation !== 'string' || !OBSERVATIONS.has(resultObservation as OrganizationResultObservation)) {
      throw new Error('ORGANIZATION_REVIEW_INVALID');
    }
  }
  if (prepareNext !== null && prepareNext !== undefined) {
    if (typeof prepareNext !== 'string' || !NEXT.has(prepareNext as PrepareNextChoice)) {
      throw new Error('ORGANIZATION_REVIEW_INVALID');
    }
  }
  return {
    lived: trim('lived', 2000),
    improved: trim('improved', 2000),
    adjust: trim('adjust', 2000),
    resultObservation: (resultObservation as OrganizationResultObservation) ?? null,
    prepareNext: (prepareNext as PrepareNextChoice) ?? null,
  };
}

export function assertOrganizationReviewComplete(review: OrganizationReview, requiresResult: boolean): void {
  if (!review.lived?.trim()) throw new Error('MISSING_LIVED');
  if (requiresResult && !review.resultObservation) throw new Error('MISSING_RESULT_OBSERVATION');
}
