import { BadRequestException, ConflictException } from '@nestjs/common';

const CIVIL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a YYYY-MM-DD string represents an actual Gregorian civil calendar date
 * (rejecting e.g. 2026-02-29, 2026-02-30, 2026-13-01).
 */
export function isValidCivilDate(value: string): boolean {
  const m = CIVIL_DATE_RE.exec(value.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Enumerates inclusive YYYY-MM-DD civil dates between `from` and `to` (capped at `maxDays`).
 */
export function enumerateCivilDays(from: string, to: string, maxDays = 45): string[] {
  if (!isValidCivilDate(from) || !isValidCivilDate(to) || from > to) return [];
  const out: string[] = [];
  const [fy, fm, fd] = from.split('-').map(Number);
  const start = Date.UTC(fy, fm - 1, fd);
  const [ty, tm, td] = to.split('-').map(Number);
  const end = Date.UTC(ty, tm - 1, td);
  const days = Math.floor((end - start) / 86_400_000) + 1;
  const capped = Math.min(days, maxDays);
  for (let i = 0; i < capped; i += 1) {
    out.push(new Date(start + i * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

export type ExecutionDatePolicyError = {
  code: 'INVALID_CIVIL_DATE' | 'FUTURE_EXECUTION_DATE';
  message: string;
};

/**
 * Pure domain check for retrospective/same-day execution writes.
 * Past and today (in the authorized server civil timezone) are allowed; future dates are strictly rejected
 * unless `allowPendingForPlanning` is true AND status === 'PENDING'.
 */
export function evaluateExecutionDatePolicy(
  rawDay: string,
  serverToday: string,
  opts?: { allowPendingForPlanning?: boolean; status?: string },
): { ok: true; day: string } | { ok: false; error: ExecutionDatePolicyError } {
  const day = rawDay.trim();
  if (!isValidCivilDate(day)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_CIVIL_DATE',
        message: 'Indica una fecha de calendario válida (YYYY-MM-DD).',
      },
    };
  }
  if (!isValidCivilDate(serverToday)) {
    return {
      ok: false,
      error: {
        code: 'INVALID_CIVIL_DATE',
        message: 'No pudimos validar la fecha actual del servidor.',
      },
    };
  }
  if (day > serverToday) {
    if (opts?.allowPendingForPlanning && opts.status === 'PENDING') {
      return { ok: true, day };
    }
    return {
      ok: false,
      error: {
        code: 'FUTURE_EXECUTION_DATE',
        message: 'Podrás registrar lo ocurrido cuando llegue este día.',
      },
    };
  }
  return { ok: true, day };
}

/**
 * Throws Nest HTTP exceptions (`BadRequestException` / `ConflictException`) on policy violation.
 */
export function assertExecutionDateAllowed(
  rawDay: string,
  serverToday: string,
  opts?: { allowPendingForPlanning?: boolean; status?: string },
): string {
  const verdict = evaluateExecutionDatePolicy(rawDay, serverToday, opts);
  if (verdict.ok) return verdict.day;
  if (verdict.error.code === 'FUTURE_EXECUTION_DATE') {
    throw new ConflictException({
      code: 'FUTURE_EXECUTION_DATE',
      message: verdict.error.message,
    });
  }
  throw new BadRequestException({
    code: 'INVALID_CIVIL_DATE',
    message: verdict.error.message,
  });
}
