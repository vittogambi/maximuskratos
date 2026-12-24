import { getApiBaseUrl } from '@/lib/api';

function headers(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function parseErr(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join('. ');
    if (typeof body.message === 'string' && body.message.trim()) return body.message;
  } catch {
    // ignore
  }
  if (res.status === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  if (res.status === 403) return 'No tienes permisos para realizar esta consulta.';
  if (res.status === 404) return 'No encontramos la información solicitada.';
  if (res.status === 429) return 'Espera unos minutos antes de volver a intentarlo.';
  return 'No pudimos cargar esta información.';
}

export interface AdminOperationalStats {
  timezone: string;
  members: {
    total: number;
    last7Days: number;
    withFoundation: number;
    withActivePlans: number;
  };
  alerts: { pending: number };
  leads: { total: number; last7Days: number };
}

export interface AdminMemberListItem {
  id: string;
  email: string;
  role: string;
  onboardingStep: string;
  createdAt: string;
  subscriptionStatus: string | null;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
  foundationConfirmed: boolean;
  foundationConfirmedAt: string | null;
  activePlansCount: number;
  diagnosticState: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
}

export interface AdminPaginatedUsers {
  items: AdminMemberListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminLeadItem {
  id: string;
  email: string;
  name: string | null;
  message: string | null;
  source: string | null;
  createdAt: string;
}

export interface AdminPaginatedLeads {
  items: AdminLeadItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sources: string[];
}

export interface AdminMemberOverview {
  account: {
    id: string;
    email: string;
    role: string;
    onboardingStep: string;
    createdAt: string;
    subscriptionStatus: string | null;
    trialEnd: string | null;
    currentPeriodEnd: string | null;
  };
  summary: {
    foundation: {
      confirmed: boolean;
      confirmedAt: string | null;
      hasDraft: boolean;
      draftUpdatedAt: string | null;
    };
    habitualActivitiesCount: number;
    plans: { total: number; active: number; preparing: number };
    exploration: {
      sessionsCount: number;
      completedSessionsCount: number;
      responsesCount: number;
      state: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
    };
    alertsCount: number;
    notesCount: number;
    weekReviewsCount: number;
  };
}

export interface AdminMemberLife {
  foundation: {
    confirmed: boolean;
    confirmedAt: string | null;
    hasDraft: boolean;
    draftUpdatedAt: string | null;
  };
  routine: Array<{
    id: string;
    kind: string;
    title: string;
    typeKey: string;
    territory: string | null;
    commitment: string;
    incorporation: string;
    schedule: unknown;
  }>;
  week: {
    weekStart: string;
    today: string;
    applied: boolean;
    appliedAt: string | null;
    sessions: Array<{
      id: string;
      activityId: string;
      title: string;
      typeKey: string;
      plannedDay: string | null;
      plannedStart: string | null;
      plannedEnd: string | null;
      nominalMinutes: number | null;
      status: string;
      origin: string;
    }>;
  };
}

export interface AdminMemberPlans {
  plans: Array<{
    id: string;
    title: string;
    outcome: string;
    territory: string | null;
    stage: string;
    criterionText: string | null;
    reviewAt: string | null;
    activatedAt: string | null;
    achievedAt: string | null;
    closedReason: string | null;
    isFocus: boolean;
    createdAt: string;
    actions: Array<{
      id: string;
      title: string;
      occasionsPerWeek: number | null;
      minutesPerOccasion: number | null;
      effectiveFrom: string | null;
      effectiveTo: string | null;
      replacesActionId: string | null;
      endedReason: string | null;
    }>;
  }>;
  recentWeekReviews: Array<{
    id: string;
    weekStart: string;
    closedAt: string;
  }>;
}

export interface AdminMemberTimeline {
  items: Array<{
    id: string;
    kind: string;
    title: string;
    detail: string | null;
    at: string;
  }>;
}

export interface AdminAccountNoteItem {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; email: string; role: string };
}

export interface AdminNotesPage {
  items: AdminAccountNoteItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminPasswordResetResult {
  status: 'accepted' | 'not_configured' | 'provider_error' | 'network_error' | 'fixture_skipped';
  message: string;
  requestedAt: string;
}

export async function fetchAdminStats(token: string, signal?: AbortSignal): Promise<AdminOperationalStats> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/stats`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchAdminMembers(
  token: string,
  params: {
    q?: string;
    foundation?: string;
    plans?: string;
    sort?: string;
    dir?: string;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal,
): Promise<AdminPaginatedUsers> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.foundation && params.foundation !== 'all') qs.set('foundation', params.foundation);
  if (params.plans && params.plans !== 'all') qs.set('plans', params.plans);
  if (params.sort) qs.set('sort', params.sort);
  if (params.dir) qs.set('dir', params.dir);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users${suffix}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchAdminLeadsPage(
  token: string,
  params: { q?: string; source?: string; sort?: string; dir?: string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<AdminPaginatedLeads> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.source && params.source !== 'ALL') qs.set('source', params.source);
  if (params.sort) qs.set('sort', params.sort);
  if (params.dir) qs.set('dir', params.dir);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/leads${suffix}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function downloadFilteredLeadsCsv(
  token: string,
  params: { q?: string; source?: string; sort?: string; dir?: string },
): Promise<void> {
  const qs = new URLSearchParams({ format: 'csv' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.source && params.source !== 'ALL') qs.set('source', params.source);
  if (params.sort) qs.set('sort', params.sort);
  if (params.dir) qs.set('dir', params.dir);
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/leads?${qs.toString()}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'contactos.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export async function fetchMemberOverview(token: string, userId: string): Promise<AdminMemberOverview> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/overview`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchMemberLife(
  token: string,
  userId: string,
  weekStart?: string,
): Promise<AdminMemberLife> {
  const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/life${qs}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchMemberPlans(token: string, userId: string): Promise<AdminMemberPlans> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/plans`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchMemberTimeline(token: string, userId: string): Promise<AdminMemberTimeline> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/timeline`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchMemberNotes(
  token: string,
  userId: string,
  page = 1,
): Promise<AdminNotesPage> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/notes?page=${page}&pageSize=20`,
    {
      headers: headers(token),
      credentials: 'include',
      cache: 'no-store',
    },
  );
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function createMemberNote(
  token: string,
  userId: string,
  body: string,
): Promise<AdminAccountNoteItem> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/notes`, {
    method: 'POST',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export interface AdminOperatorCandidate {
  id: string;
  email: string;
  createdAt: string;
}

export interface AdminOperatorCandidatesPage {
  items: AdminOperatorCandidate[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function fetchAdminOperatorsFiltered(
  token: string,
  params: { q?: string; role?: string } = {},
  signal?: AbortSignal,
): Promise<Array<{ id: string; email: string; role: 'ADMIN' | 'SUPER_ADMIN'; createdAt: string }>> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.role && params.role !== 'ALL') qs.set('role', params.role);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/operators${suffix}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchOperatorCandidates(
  token: string,
  params: { q?: string; page?: number; pageSize?: number } = {},
  signal?: AbortSignal,
): Promise<AdminOperatorCandidatesPage> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/operators/candidates${suffix}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export interface AdminAuditLogItem {
  id: string;
  createdAt: string;
  actor: { id: string; label: string; role: string | null };
  target: { id: string; label: string };
  resource: string;
  resourceId: string | null;
  actionLabel: string;
  outcome: string | null;
  requestId: string;
  details: Record<string, string | number | boolean>;
}

export interface AdminAuditLogsPage {
  items: AdminAuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  coverageNote: string;
}

export type SystemStateCode =
  | 'OPERATIVO'
  | 'DEGRADADO'
  | 'NO_DISPONIBLE'
  | 'SIN_CONFIGURAR'
  | 'DESHABILITADO'
  | 'SIN_INFORMACION';

export interface AdminSystemView {
  checkedAt: string;
  build: {
    service: string;
    commit: string;
    branch: string;
    dirty: boolean;
    builtAt: string;
    environment: string;
    source: string;
  };
  clock: { mode: string; civilToday: string };
  services: Array<{ id: string; label: string; state: SystemStateCode; detail: string }>;
  worker: { lastRunAt: string | null; status: string; processedCount: number; failedCount: number };
  queues: { pendingNotifications: number; failedNotifications: number; pendingWebhooks: number };
  integrations: Array<{ id: string; label: string; state: SystemStateCode; detail: string }>;
  technical: Array<{ label: string; value: string }>;
}

export async function fetchAdminAuditLogs(
  token: string,
  params: {
    from?: string;
    to?: string;
    actor?: string;
    target?: string;
    resource?: string;
    page?: number;
    pageSize?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminAuditLogsPage> {
  const qs = new URLSearchParams();
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.actor?.trim()) qs.set('actor', params.actor.trim());
  if (params.target?.trim()) qs.set('target', params.target.trim());
  if (params.resource && params.resource !== 'ALL') qs.set('resource', params.resource);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/audit-logs${suffix}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function fetchAdminSystem(token: string, signal?: AbortSignal): Promise<AdminSystemView> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/system`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export type BetaInvitationItem = {
  id: string;
  email: string;
  status: 'PENDING' | 'REGISTERED' | 'REVOKED' | 'EXPIRED';
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  memberId: string | null;
  mailStatus: string | null;
  mailAt: string | null;
};

export type BetaInvitationsPage = {
  page: number;
  pageSize: number;
  total: number;
  items: BetaInvitationItem[];
};

export async function fetchBetaInvitations(
  token: string,
  query: { q?: string; status?: string; page?: number },
): Promise<BetaInvitationsPage> {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.status) params.set('status', query.status);
  if (query.page) params.set('page', String(query.page));
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/beta-invitations?${params.toString()}`, {
    headers: headers(token),
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function authorizeBetaInvitation(token: string, email: string) {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/beta-invitations`, {
    method: 'POST',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email }),
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json() as Promise<{ status: string; mailStatus: string | null; memberId: string | null }>;
}

export async function revokeBetaInvitation(token: string, id: string) {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/beta-invitations/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
    headers: headers(token),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}

export async function reissueBetaInvitation(token: string, id: string) {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/admin/beta-invitations/${encodeURIComponent(id)}/reissue`, {
    method: 'POST',
    headers: headers(token),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json() as Promise<{ mailStatus: string | null }>;
}

export async function triggerMemberPasswordReset(
  token: string,
  userId: string,
): Promise<AdminPasswordResetResult> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}/password-reset`,
    {
      method: 'POST',
      headers: headers(token),
      credentials: 'include',
    },
  );
  if (!res.ok) throw new Error(await parseErr(res));
  return res.json();
}
