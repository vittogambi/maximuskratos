import { setAccessToken } from './auth/auth-storage';
import { toAuthUserMessage, type AuthErrorContext } from './auth/auth-errors';
import type { WelcomeState } from './welcome';
import { invalidateMemberSectionCache } from '@/lib/member-section-cache';

/** Absolute API origin (Swagger, server-side). */
export const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Browser fetch base — same-origin proxy in local dev avoids CORS and ad-blockers on /register. */
function apiBaseUrl(): string {
  if (typeof window === 'undefined') return API_ORIGIN;
  if (API_ORIGIN.includes('localhost:') || API_ORIGIN.includes('127.0.0.1:')) {
    return '';
  }
  return API_ORIGIN;
}

export type AuthUser = {
  id: string;
  email: string;
  role: string;
};

export type AuthResponse = {
  accessToken: string;
  user: AuthUser;
};

/** Decided by the API from the authenticated account. The client never grants it. */
export type MemberAccess = {
  canUseMemberProduct: boolean;
  isMemberPreview: boolean;
};

export type MeResponse = AuthUser & {
  onboardingStep: string;
  createdAt: string;
  welcome?: WelcomeState | null;
  subscription: {
    status: string;
    trialEnd: string | null;
    currentPeriodEnd: string | null;
  } | null;
  access: MemberAccess;
};

export type AdminUser = {
  id: string;
  email: string;
  role: string;
  onboardingStep: string;
  createdAt: string;
  subscriptionStatus: string | null;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
};

export type Lead = {
  id: string;
  email: string;
  name: string | null;
  message: string | null;
  source: string | null;
  createdAt: string;
};

export type AdminStats = {
  users: { total: number; last7Days: number };
  leads: { total: number; last7Days: number };
};

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function parseError(
  res: Response,
  context?: AuthErrorContext,
): Promise<string> {
  let raw = res.statusText || '';
  try {
    const body = await res.json();
    if (Array.isArray(body.message)) raw = body.message.join(', ');
    else if (typeof body.message === 'string') raw = body.message;
  } catch {
    /* ignore */
  }
  if (context) {
    return toAuthUserMessage(raw, res.status, context);
  }
  return raw || 'Request failed';
}

function authHeaders(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` };
}

export async function apiRegister(
  email: string,
  password: string,
  inviteToken?: string,
): Promise<AuthResponse> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password, ...(inviteToken ? { inviteToken } : {}) }),
  });
  if (!res.ok) throw new Error(await parseError(res, 'register'));
  return res.json();
}

export async function apiAdmissionMode(): Promise<{ invitationRequired: boolean }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/admission`, { credentials: 'include' });
  if (!res.ok) return { invitationRequired: true };
  return res.json();
}

export async function apiLogin(
  email: string,
  password: string,
): Promise<AuthResponse> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(await parseError(res, 'login'));
  return res.json();
}

export async function apiRefresh(): Promise<{ accessToken: string }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new HttpError(await parseError(res), res.status);
  return res.json();
}

let refreshInflight: Promise<string | null> | null = null;

/** One refresh for concurrent 401s. A failed refresh does not retry. */
export function refreshAccessOnce(): Promise<string | null> {
  if (!refreshInflight) {
    refreshInflight = apiRefresh()
      .then((body) => {
        setAccessToken(body.accessToken);
        return body.accessToken;
      })
      .catch(() => null)
      .finally(() => {
        refreshInflight = null;
      });
  }
  return refreshInflight;
}

/** Retries a 401 once with the refresh cookie. A second 401 is returned as-is. */
export async function fetchAuthed(token: string, path: string, init?: RequestInit): Promise<Response> {
  const run = (bearer: string) => fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${bearer}`,
    },
    credentials: 'include',
  });
  const first = await run(token);
  if (first.status !== 401) return first;
  const next = await refreshAccessOnce();
  if (!next || next === token) return first;
  return run(next);
}

export async function apiLogout(): Promise<void> {
  await fetch(`${apiBaseUrl()}/api/v1/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
}

export async function apiMe(accessToken: string): Promise<MeResponse> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/me`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new HttpError(await parseError(res), res.status);
  return res.json();
}

export async function apiUpdateWelcome(
  accessToken: string,
  body: {
    version: 'bienvenida@1';
    status: 'in_progress' | 'skipped' | 'completed';
    scene: 1 | 2 | 3 | 4;
    intent: WelcomeState['intent'];
    baseUpdatedAt: string | null;
    confirmIntent?: boolean;
  },
): Promise<{ welcome: WelcomeState }> {
  const res = await fetchAuthed(accessToken, '/api/v1/auth/me/welcome', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new HttpError(await parseError(res), res.status);
  return res.json();
}

export async function apiForgotPassword(email: string): Promise<{ success: boolean }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiResetPassword(
  token: string,
  password: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiCreateLead(data: {
  email: string;
  name?: string;
  message?: string;
  source?: string;
}): Promise<{ success: boolean; id: string }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminJourney(accessToken: string, userId: string, sessionId?: string): Promise<AdminJourney> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/users/${userId}/journey${query}`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminResponses(accessToken: string, userId: string, sessionId: string, module: string, page = 1): Promise<AdminResponsePage> {
  const query = `?module=${encodeURIComponent(module)}&page=${page}`;
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/users/${userId}/sessions/${sessionId}/responses${query}`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminAlerts(accessToken: string, query: { userId?: string; sessionId?: string; page?: number; module?: string; rule?: string } = {}): Promise<AdminAlertPage> {
  const params = new URLSearchParams();
  if (query.userId) params.set('userId', query.userId);
  if (query.sessionId) params.set('sessionId', query.sessionId);
  if (query.module) params.set('module', query.module);
  if (query.rule) params.set('rule', query.rule);
  if (query.page) params.set('page', String(query.page));
  const path = query.userId ? `/api/v1/admin/users/${query.userId}/alerts` : '/api/v1/admin/alerts';
  const res = await fetch(`${apiBaseUrl()}${path}?${params.toString()}`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export type AdminJourney = {
  account: { id: string; email: string; role: string; onboardingStep: string };
  sessions: { id: string; status: string; version: string; definitionRef: string | null; startedAt: string; completedAt: string | null; lastActivityAt: string; responseCount: number }[];
  selectedSessionId: string | null;
  modules: { slug: string; phase?: string; sheet?: string; title: string; intro: string; answered: number; total: number }[];
  profile: Record<string, unknown> | null;
  alertState: 'NONE' | 'PENDING' | 'HISTORY_UNAVAILABLE' | 'READY' | 'ERROR';
  alignment: { id: string; kind: string; methodVersion: string; sessionId: string | null; computedAt: string; output: unknown }[];
  declared: { status: string; total: number | null; pillars: { E: number | null; M: number | null; C: number | null }; coverage: { answered: number; required: number }; revision: number | null } | null;
  direction: { revision: number; confirmedAt: string | null; status: string | null; statement: string | null; name: string | null } | null;
  signed: { revision: number; confirmedAt: string | null; name: string | null; contract: string | null; contractView: unknown } | null;
  draftIsLater: boolean;
  rules: { questionId: string | null; questionRef: string; text: string; moduleSlug: string | null; value: string | null; status: 'FIRED' | 'NOT_FIRED'; rule: string }[];
  ikigai: {
    activities: { sourceRef: string | null; field: string | null; ambit: string; option: string; answer: string; recognized: boolean; raw: string | null }[];
    synthesis: unknown;
    experiments: { id: string; status: string; hypothesis: string | null; sample?: string | null; opportunity?: string | null; missing?: string | null }[];
  };
};

export type AdminResponsePage = {
  module: { slug: string; title: string; intro: string };
  page: number;
  pageSize?: number;
  total: number;
  items: {
    questionId: string;
    text: string;
    type: string;
    status: string;
    sourceRef?: string | null;
    instrument?: string | null;
    anchors: { label: string; value: string }[];
    selected: { label: string; value: string }[];
    freeText: string | null;
    answeredAt: string | null;
    revision: number | null;
  }[];
};

export type AdminAlertPage = {
  state: 'READY' | 'ERROR';
  page: number;
  total: number;
  items: {
    id: string;
    userId: string;
    email: string;
    sessionId: string;
    questionId: string | null;
    questionRef: string;
    ruleVersion: string;
    productRule: string;
    responseValue: string | null;
    responseRevision: number;
    answeredAt: string | null;
    detectedAt: string;
    provenance: string;
    matchesCurrentResponse: boolean;
    moduleSlug: string | null;
  }[];
};

export async function apiAdminUsers(accessToken: string): Promise<AdminUser[]> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/users`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminLeads(accessToken: string): Promise<Lead[]> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/leads`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminStats(accessToken: string): Promise<AdminStats> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/stats`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function downloadAdminLeadsCsv(accessToken: string): Promise<void> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/leads?format=csv`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'leads.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Billing ──────────────────────────────────────────────────────────────────

export type Plan = {
  id: string;
  code: string;
  name: string;
  periodMonths: number;
  priceAmount: number;
  currency: string;
  discountPct: number | null;
  conditions: string | null;
  benefits: string[];
  active: boolean;
  sortOrder: number;
  highlightLabel: string | null;
  promoText: string | null;
  trialDaysOverride: number | null;
  autoRenews: boolean;
  providerId: string | null;
  monthlyEquivalent: number;
  createdAt: string;
  updatedAt: string;
};

export type PublicPlansResponse = {
  trialDays: number;
  plans: Plan[];
};

export type PlanInput = {
  code?: string;
  name?: string;
  periodMonths?: number;
  priceAmount?: number;
  currency?: string;
  discountPct?: number | null;
  conditions?: string | null;
  benefits?: string[];
  active?: boolean;
  sortOrder?: number;
  highlightLabel?: string | null;
  promoText?: string | null;
  trialDaysOverride?: number | null;
  autoRenews?: boolean;
  providerId?: string | null;
};

export async function apiBillingPlans(): Promise<PublicPlansResponse> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/billing/plans`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminPlans(accessToken: string): Promise<Plan[]> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/plans`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export interface AdminOperator {
  id: string;
  email: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  createdAt: string;
}

export interface RoleChangeResult {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN';
  previousRole: 'USER' | 'ADMIN';
  changed: boolean;
}

export async function apiAdminOperators(accessToken: string): Promise<AdminOperator[]> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/operators`, {
    headers: authHeaders(accessToken),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminUpdateUserRole(
  accessToken: string,
  userId: string,
  role: 'USER' | 'ADMIN',
): Promise<RoleChangeResult> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ role }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminCreatePlan(accessToken: string, data: PlanInput): Promise<Plan> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/plans`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminUpdatePlan(
  accessToken: string,
  id: string,
  data: PlanInput,
): Promise<Plan> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/plans/${id}`, {
    method: 'PATCH',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiAdminUpdateBillingSettings(
  accessToken: string,
  trialDays: number,
): Promise<{ trialDays: number }> {
  const res = await fetch(`${apiBaseUrl()}/api/v1/admin/billing-settings`, {
    method: 'PATCH',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ trialDays }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export function getApiDocsUrl(): string {
  return `${API_ORIGIN}/api/v1/docs`;
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') return apiBaseUrl();
  return API_ORIGIN;
}

// ─── Diagnostic ───────────────────────────────────────────────────────────────

export type AnswerOptionDto = {
  id: string;
  order: number;
  textEs: string;
  value: string;
};

export type MeasureField = {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
};

export type LineField = { key: string; label: string };

export type QuestionCapture =
  | { kind: 'measures'; fields: MeasureField[] }
  | { kind: 'hours'; min: number; max: number }
  | { kind: 'lines'; fields: LineField[] }
  | { kind: 'number'; unit: string; min: number; max: number }
  | { kind: 'birthdate'; minAge: number; maxAge: number }
  | { kind: 'ikigai'; lens: string; others: string[] }
  | { kind: 'activity'; field: 'pasion' | 'vocacion' | 'mision' | 'profesion'; ambits?: { label: string; options: string[] }[] }
  | { kind: 'archetype' };

export type QuestionDto = {
  id: string;
  type: 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'SCALE_1_5' | 'FREE_TEXT' | 'RANKING';
  textEs: string;
  sourceRef?: string | null;
  contextEs: string | null;
  maxSelections: number | null;
  scaleType: 'BEHAVIORAL' | 'FREQUENCY' | null;
  reasonPromptEs: string | null;
  reasonThreshold: number | null;
  options: AnswerOptionDto[];
  capture?: QuestionCapture | null;
  heading?: string | null;
  allowedExceptions?: string[];
  answerRevision?: number;
  /** Option values already saved in this module, keyed by sourceRef. */
  savedChoices?: Record<string, string>;
  /** Activity questions in this module that already have ámbito, idea y respuesta. */
  filledActivities?: string[];
  activityNotes?: { sourceRef: string; text: string }[];
  savedAnswer?: {
    selectedOptionIds: string[];
    freeText: string | null;
    exceptionKind: string | null;
    rankingOrder: string[];
  } | null;
  previousQuestionId?: string | null;
  isFirstInModule?: boolean;
};

export type AreaSectionDto = {
  slug: string;
  titleEs: string;
  answered: number;
  total: number;
  current: boolean;
};

export type AuditCloseDto = {
  diagnostic: string | null;
  total: number | null;
  totalMax: number;
  sections: {
    slug: string;
    titleEs: string;
    sum: number;
    max: number;
    status: 'review' | 'ok';
    markLabel: string;
  }[];
  revisitQuestionId: string | null;
  senseNote: string;
  incompleteNote: string | null;
};

export type SessionStateDto = {
  phase: string;
  completionPct: number;
  currentModuleSlug: string | null;
  currentModuleTitle: string | null;
  currentModuleIntro: string | null;
  currentModuleIcon: string | null;
  moduleProgress: number;
  selfKnowledgePct: number;
  isModuleStart: boolean;
  currentQuestionIndex: number | null;
  moduleQuestionCount: number | null;
  showWelcomeScreen: boolean;
  currentModuleOrder: number | null;
  totalModules: number;
  currentModuleEstimatedMinutes: number | null;
  passQuestionIndex?: number;
  passQuestionCount?: number;
  passSettledCount?: number;
  focusTerritory?: string | null;
  personalDepth?: boolean;
  currentTerritory?: string | null;
  areaSections?: AreaSectionDto[];
  backIntroModuleSlug?: string | null;
};

export type ModuleProgressDto = {
  slug: string;
  titleEs: string;
  iconKey: string | null;
  status: 'LOCKED' | 'AVAILABLE' | 'IN_PROGRESS' | 'COMPLETE';
  estimatedMinutes: number;
  answeredQuestions: number;
  totalQuestions: number;
};

export type DiagnosticProgressDto = {
  completionPct: number;
  selfKnowledgePct: number;
  modules: ModuleProgressDto[];
} | null;

export type MasterProfileDto = {
  archetypePrimary: string;
  archetypeSecondary: string | null;
  scores: Record<string, number>;
  indices: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
  risks: string[];
  potentials: string[];
  bottlenecks: string[];
  priorities: string[];
  segmentTags: string[];
  generatedAt: string;
} | null;

export type NextStep =
  | { type: 'question'; data: QuestionDto }
  | { type: 'module_outro'; data: { moduleSlug: string; titleEs: string; outroText: string; readings?: { label: string; detail: string }[]; auditClose?: AuditCloseDto } }
  | { type: 'phase_end'; data: { phase: string; completionPct: number; selfKnowledgePct: number } }
  | { type: 'diagnostic_complete'; data: { archetypePrimary: string; selfKnowledgePct: number } }
  | { type: 'territory_complete'; data: { territory: string } }
  | { type: 'territory_pause'; data: { territory: string; moduleSlug: string } };

export type DiagnosticState = {
  sessionState: SessionStateDto;
  nextStep: NextStep;
};

export type SubmitResponsePayload = {
  questionId: string;
  selectedOptionIds?: string[];
  freeText?: string;
  rankingOrder?: string[];
  latencyMs?: number;
  editCount?: number;
  exceptionKind?: 'UNKNOWN' | 'NOT_APPLICABLE' | 'DECLINED' | 'PENDING';
  expectedRevision?: number;
};

export async function apiDiagnosticRestart(accessToken: string): Promise<DiagnosticState> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/restart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiDiagnosticStart(accessToken: string, options: { general?: boolean } = {}): Promise<DiagnosticState> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options.general ? { scope: 'general' } : {}),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiDiagnosticStartTerritory(accessToken: string, territory: string): Promise<DiagnosticState> {
  const res = await fetchAuthed(accessToken, `/api/v1/diagnostic/territory/${encodeURIComponent(territory)}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export type DiagnosticStateQuery = {
  at?: string;
  after?: string;
  introModule?: string;
  module?: string;
  territory?: string;
};

export async function apiDiagnosticState(
  accessToken: string,
  query?: DiagnosticStateQuery,
): Promise<DiagnosticState> {
  const params = new URLSearchParams();
  if (query?.at) params.set('at', query.at);
  if (query?.after) params.set('after', query.after);
  if (query?.introModule) params.set('introModule', query.introModule);
  if (query?.module) params.set('module', query.module);
  if (query?.territory) params.set('territory', query.territory);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const res = await fetchAuthed(accessToken, `/api/v1/diagnostic/state${suffix}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiDiagnosticSubmitResponse(
  accessToken: string,
  payload: SubmitResponsePayload,
): Promise<DiagnosticState> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/response', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const error = new Error(await parseError(res)) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
  invalidateMemberSectionCache();
  return res.json();
}

export async function apiDiagnosticProfile(accessToken: string): Promise<MasterProfileDto> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/profile');
  if (!res.ok) throw new Error(await parseError(res));
  // NestJS returns an empty body for null — res.json() would throw
  const text = await res.text();
  if (!text.trim()) return null;
  return JSON.parse(text) as MasterProfileDto;
}

export async function apiDiagnosticProgress(accessToken: string): Promise<DiagnosticProgressDto> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/progress');
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export type DeclaredResponseItem = {
  questionId: string;
  sourceRef: string | null;
  territory: string | null;
  promptEs: string;
  type: string;
  scaleType: string | null;
  options: Array<{ id: string; value: string; label: string; order: number }>;
  selectedValues: string[];
  selectedLabels: string[];
  freeText: string | null;
  exceptionKind: string | null;
  skipped: boolean;
  revision: number;
  answeredAt: string;
};

export type DeclaredResponseModule = {
  moduleSlug: string;
  moduleTitle: string;
  moduleOrder: number;
  items: DeclaredResponseItem[];
};

export type DeclaredResponsesPayload = {
  sessionId: string | null;
  totalAnswered: number;
  modules: DeclaredResponseModule[];
};

export async function apiDiagnosticDeclaredResponses(
  accessToken: string,
  territory?: string,
): Promise<DeclaredResponsesPayload> {
  const qs = territory ? `?territory=${encodeURIComponent(territory)}` : '';
  const res = await fetchAuthed(accessToken, `/api/v1/diagnostic/responses${qs}`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiDiagnosticWelcomeSeen(
  accessToken: string,
): Promise<{ success: boolean }> {
  const res = await fetchAuthed(accessToken, '/api/v1/diagnostic/welcome-seen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function apiDiagnosticOutroSeen(
  accessToken: string,
  moduleSlug: string,
): Promise<{ success: boolean }> {
  const res = await fetchAuthed(accessToken, `/api/v1/diagnostic/outro-seen/${moduleSlug}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
