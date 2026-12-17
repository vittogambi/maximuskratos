import { addIsoDays } from '../civil-date';
import type { ScheduleDoc } from './schedule';

export type PolicyRow = {
  id: string;
  activityId: string;
  revision: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  title: string;
  typeKey: string;
  territory: string | null;
  commitment: string;
  tracking: string;
  incorporation: string;
  exclusive: boolean;
  schedule: ScheduleDoc;
};

export function policyStartsOn(today: string, hadExecutionToday: boolean): string {
  return hadExecutionToday ? addIsoDays(today, 1) : today;
}

export function policyCovers(policy: PolicyRow, day: string): boolean {
  if (policy.effectiveFrom > day) return false;
  if (policy.effectiveTo !== null && policy.effectiveTo <= day) return false;
  return true;
}

export function policyOnDay(policies: PolicyRow[], day: string): PolicyRow | null {
  const hits = policies.filter((policy) => policyCovers(policy, day));
  if (hits.length === 0) return null;
  return hits.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
}

export function hadExecutionToday(
  occurrences: { plannedDay: string | null; shield: string | null }[],
  today: string,
): boolean {
  return occurrences.some((row) => row.shield === 'EXECUTED' && row.plannedDay === today);
}

export function programmingUnchanged(previous: PolicyRow | null, next: Pick<PolicyRow, 'schedule'>): boolean {
  if (!previous) return false;
  return JSON.stringify(previous.schedule.lines) === JSON.stringify(next.schedule.lines);
}
