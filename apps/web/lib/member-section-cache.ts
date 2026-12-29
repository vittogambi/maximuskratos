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

const HOME_STORE = 'mk_section_home';
const WEEK_STORE = 'mk_section_week';
const PROFILE_STORE = 'mk_section_profile';
const ACCOUNT_STORE = 'mk-session-account';

function readStore<T>(key: string): T | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStore(key: string, value: unknown): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota */
  }
}

function clearStore(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(HOME_STORE);
  sessionStorage.removeItem(WEEK_STORE);
  sessionStorage.removeItem(PROFILE_STORE);
}

export function rememberedMemberAccountId(): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  return sessionStorage.getItem(ACCOUNT_STORE);
}

export function memberSectionGeneration(): number {
  return generation;
}

export function peekHomeSection(userId: string | null | undefined): HomeCache | null {
  const id = userId || rememberedMemberAccountId();
  if (!id) return null;
  if (homeCache && homeCache.userId === id) return homeCache;
  const stored = readStore<HomeCache>(HOME_STORE);
  if (!stored || stored.userId !== id) return null;
  homeCache = stored;
  return stored;
}

export function writeHomeSection(entry: HomeCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  homeCache = entry;
  writeStore(HOME_STORE, entry);
}

export function peekWeekSection(userId: string | null | undefined): WeekCache | null {
  const id = userId || rememberedMemberAccountId();
  if (!id) return null;
  if (weekCache && weekCache.userId === id) return weekCache;
  const stored = readStore<WeekCache>(WEEK_STORE);
  if (!stored || stored.userId !== id) return null;
  weekCache = stored;
  return stored;
}

export function writeWeekSection(entry: WeekCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  weekCache = entry;
  writeStore(WEEK_STORE, entry);
}

export function peekProfileSection(userId: string | null | undefined): ProfileCache | null {
  const id = userId || rememberedMemberAccountId();
  if (!id) return null;
  if (profileCache && profileCache.userId === id) return profileCache;
  const stored = readStore<ProfileCache>(PROFILE_STORE);
  if (!stored || stored.userId !== id) return null;
  profileCache = stored;
  return stored;
}

export function writeProfileSection(entry: ProfileCache, generationAtRead?: number): void {
  if (generationAtRead != null && generationAtRead !== generation) return;
  profileCache = entry;
  writeStore(PROFILE_STORE, entry);
}

export function clearMemberSectionCache(): void {
  generation += 1;
  homeCache = null;
  weekCache = null;
  profileCache = null;
  clearStore();
}

/** Drop cached member sections after a confirmed mutation so the next read is fresh. */
export function invalidateMemberSectionCache(): void {
  clearMemberSectionCache();
}
