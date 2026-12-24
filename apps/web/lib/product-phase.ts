/**
 * Internal launch switch only — never surface "fase" language in UI.
 * `true` = public site stays in early access copy.
 * Authenticated accounts still enter the questionnaire. `false` = that public copy also opens.
 *
 * Keep in sync with apps/api/src/product-phase.ts. Flip both in the same commit.
 */
export const EARLY_ACCESS_MODE = true;

/**
 * DEC-03: reversible member presentation of the global "Alineación general" score.
 * Independent of EARLY_ACCESS_MODE. Does not change scoring or API contracts.
 */
export const SHOW_GENERAL_ALIGNMENT = false;

export function isEarlyAccessMode(): boolean {
  return EARLY_ACCESS_MODE;
}

export function isFullProductOpen(): boolean {
  return !EARLY_ACCESS_MODE;
}

/** @deprecated Use isFullProductOpen */
export function isDiagnosticOpen(): boolean {
  return isFullProductOpen();
}
