import type { CalendarPayload, MemberDashboard, OccasionSummaryPayload, ReturnReading } from '@/lib/journey-api';
import type { MemberIntelligenceView } from '@/lib/journey-api';
import type { SnapshotResponse, TemplateResponse } from '@/lib/life/life-types';
import type { WeekPlanEntryView, WeekPlanWeekView } from '@/lib/week-plan-api';
import type { HabitualHomeSummary } from '@/features/home/habitual-home';

type HomeCache = {
  userId: string;
  data: MemberDashboard;
  retorno: ReturnReading | null;
  weekEntry: WeekPlanEntryView['entry'] | null;
  weekPlanView: WeekPlanWeekView | null;
  calendar: CalendarPayload | null;
  summary: OccasionSummaryPayload | null;
  lifeAccess: 'skip' | 'loading' | 'open' | 'confirmed';
  habit: HabitualHomeSummary | null;
  lifeTemplate: TemplateResponse | null;
  lifeSnapshot: SnapshotResponse | null;
  todayOpen: { day: string; name: string; minutes: number } | null;
};

type WeekCache = {
  userId: string;
  template: TemplateResponse;
  snapshot: SnapshotResponse | null;
};

type ProfileCache = {
  userId: string;
  data: MemberIntelligenceView;
};

let homeCache: HomeCache | null = null;
let weekCache: WeekCache | null = null;
let profileCache: ProfileCache | null = null;
let generation = 0;

export function memberSectionGeneration(): number {
  return generation;
}

export function peekHomeSection(userId: string | null | undefined): HomeCache | null {
  if (!userId || !homeCache || homeCache.userId !== userId) return null;
  return homeCache;
}

export function writeHomeSection(entry: HomeCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  homeCache = entry;
}

export function peekWeekSection(userId: string | null | undefined): WeekCache | null {
  if (!userId || !weekCache || weekCache.userId !== userId) return null;
  return weekCache;
}

export function writeWeekSection(entry: WeekCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  weekCache = entry;
}

export function peekProfileSection(userId: string | null | undefined): ProfileCache | null {
  if (!userId || !profileCache || profileCache.userId !== userId) return null;
  return profileCache;
}

export function writeProfileSection(entry: ProfileCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  profileCache = entry;
}

export function clearMemberSectionCache(): void {
  generation += 1;
  homeCache = null;
  weekCache = null;
  profileCache = null;
}

/** Drop cached member sections after a confirmed mutation so the next read is fresh. */
export function invalidateMemberSectionCache(): void {
  clearMemberSectionCache();
}
