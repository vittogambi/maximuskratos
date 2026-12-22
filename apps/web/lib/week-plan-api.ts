import { fetchAuthed } from '@/lib/api';
import { JourneyApiError, send } from '@/lib/journey-api';
import { invalidateMemberSectionCache } from '@/lib/member-section-cache';
import { friendlyNetworkError } from '@/lib/utils/network-error';

export type CommitmentKind = 'WORK' | 'STUDY' | 'COMMUTE' | 'CARE' | 'OTHER';
export type DayMoment = 'MORNING' | 'AFTERNOON' | 'EVENING';

export type CommitmentTime =
  | { kind: 'AT'; start: string; end: string; spansNextDay?: boolean }
  | { kind: 'MOMENT'; moment: DayMoment }
  | { kind: 'VARIES' };

export type CommitmentException =
  | { day: number; kind: 'SKIP' }
  | { day: number; kind: 'OVERRIDE'; label?: string; time?: CommitmentTime };

export type Commitment = {
  id: string;
  kind: CommitmentKind;
  label: string;
  days: number[];
  time: CommitmentTime;
  exceptions?: CommitmentException[];
};

export type RestWindow = {
  id: string;
  days: number[];
  sleep: string;
  wake: string;
  spansNextDay?: boolean;
};

export type RestPayload =
  | { status: 'SKIPPED' }
  | { status: 'ANSWERED'; windows: RestWindow[] };

export type FocusArea = 'REST_BODY' | 'TASKS' | 'RELATIONSHIPS' | 'MONEY' | 'PERSONAL_SPACE';

export type PlanTerritory = 'MENTALIDAD' | 'FINANZAS' | 'RELACIONES' | 'SALUD_FISICA';

export type ActionRef = { kind: 'NEW'; key: string } | { kind: 'EXISTING'; actionId: string };

export type PlacementTime =
  | { kind: 'AT'; start: string }
  | { kind: 'MOMENT'; moment: DayMoment }
  | { kind: 'ANY' };

export type Placement = { id: string; day: number; time: PlacementTime };

export type NewActionFrequency =
  | { kind: 'WEEKLY'; occasionsPerWeek: number }
  | { kind: 'ONCE' }
  | null;

export type NewAction = {
  key: string;
  title: string;
  doneWhen: string | null;
  frequency: NewActionFrequency;
  minutesPerOccasion: number | null;
  placements: Placement[];
};

export type ActionReference = { actionId: string; placements: Placement[]; contractDigest: string };

export type SpaceReservedTime =
  | { kind: 'AT'; start: string; end: string; spansNextDay?: boolean }
  | { kind: 'MOMENT'; moment: DayMoment };

export type SpaceAnswer =
  | { kind: 'COVERED'; by: ActionRef }
  | { kind: 'RESERVED'; id: string; label: string; days: number[]; time: SpaceReservedTime }
  | { kind: 'NOT_NOW' };

export type WeekObstacle = {
  id: string;
  obstacle: string;
  alternative: string | null;
  appliesTo: ActionRef | null;
};

export type WeekPlanPayload = {
  commitments: Commitment[] | null;
  rest: RestPayload | null;
  focus: { area: FocusArea | null; note: string | null } | null;
  result: { outcome: string | null; recognition: string | null; recognitionUnsure: boolean } | null;
  newActions: NewAction[];
  references: ActionReference[];
  spaces: { relationship: SpaceAnswer | null; personal: SpaceAnswer | null } | null;
  obstacles: WeekObstacle[];
  reviewAt?: string | null;
  reviewTime?: string | null;
  reviewDurationMin?: number | null;
};

export type ReferenceStatus = 'AVAILABLE' | 'CHANGED' | 'PAUSED' | 'ENDED' | 'NOT_IN_WEEK' | 'NOT_FOUND';

export type AvailableSchedule =
  | { kind: 'FIXED'; days: number[] }
  | { kind: 'FLEXIBLE'; occasions: number };

export type AvailableAction = {
  actionId: string;
  planId: string;
  planTitle: string;
  title: string;
  doneWhen: string;
  cue: string | null;
  minimumVersion: string | null;
  minutesPerOccasion: number | null;
  schedule: AvailableSchedule;
  windowEndsThisWeek: boolean;
  contractDigest: string;
};

export type DraftReferenceView = {
  actionId: string;
  status: ReferenceStatus;
  title: string | null;
  planTitle: string | null;
};

export type ContinuablePlan = {
  id: string;
  title: string;
  territory: PlanTerritory | null;
};

export type WeekPlanDraftView = {
  today: string;
  timezone: string;
  currentWeekStart: string;
  nextWeekStart: string;
  suggestedWeekStart: string;
  allowedWeekStarts: string[];
  availableActions: Record<string, AvailableAction[]>;
  draftReferences: DraftReferenceView[];
  continuablePlan: ContinuablePlan | null;
  suggestedTerritory: PlanTerritory | null;
  defaultReviewOn: string;
  draft: {
    id: string;
    weekStart: string;
    revision: number;
    payload: WeekPlanPayload;
    updatedAt: string;
    stale: boolean;
    status?: string;
  } | null;
  createdPlanId?: string | null;
  repeated?: boolean;
};

export type SaveWeekPlanDraftBody = {
  weekStart: string;
  expectedRevision: number;
  commitments?: Commitment[] | null;
  rest?: RestPayload | null;
  focus?: WeekPlanPayload['focus'];
  result?: WeekPlanPayload['result'];
  actions?: { newActions: NewAction[]; references: ActionReference[] };
  spaces?: WeekPlanPayload['spaces'];
  obstacles?: WeekObstacle[];
  acknowledgeChanged?: string[];
};

export function emptyWeekPlanPayload(): WeekPlanPayload {
  return {
    commitments: null,
    rest: null,
    focus: null,
    result: null,
    newActions: [],
    references: [],
    spaces: null,
    obstacles: [],
  };
}

export function normalizePayload(raw: Partial<WeekPlanPayload> | null | undefined): WeekPlanPayload {
  const base = emptyWeekPlanPayload();
  if (!raw) return base;
  return {
    commitments: raw.commitments ?? base.commitments,
    rest: raw.rest ?? base.rest,
    focus: raw.focus ?? base.focus,
    result: raw.result ?? base.result,
    newActions: raw.newActions ?? base.newActions,
    references: raw.references ?? base.references,
    spaces: raw.spaces ?? base.spaces,
    obstacles: raw.obstacles ?? base.obstacles,
    ...(raw.reviewAt !== undefined ? { reviewAt: raw.reviewAt } : {}),
    ...(raw.reviewTime !== undefined ? { reviewTime: raw.reviewTime } : {}),
    ...(raw.reviewDurationMin !== undefined ? { reviewDurationMin: raw.reviewDurationMin } : {}),
  };
}

export class WeekPlanApiError extends JourneyApiError {
  readonly field: string | null;
  readonly actionId: string | null;
  readonly referenceStatus: ReferenceStatus | null;

  constructor(
    message: string,
    status: number,
    code: string | null,
    extras: { field?: string | null; actionId?: string | null; referenceStatus?: ReferenceStatus | null } = {},
  ) {
    super(message, status, code, null, [], null);
    this.name = 'WeekPlanApiError';
    this.field = extras.field ?? null;
    this.actionId = extras.actionId ?? null;
    this.referenceStatus = extras.referenceStatus ?? null;
  }
}

export type WeekPlanEntryView = WeekPlanDraftView & {
  entry: {
    draftOpen: boolean;
    currentWeekOrganized: boolean;
    currentWeekStart: string;
    reviewDueWeekStarts: string[];
    primaryEntry: 'organize' | 'resume_draft' | 'review_organization' | 'semana';
  };
};

export type WeekOrganizationRow = {
  id: string;
  weekStart: string;
  revision: number;
  payload: WeekPlanPayload;
  confirmedAt: string | null;
  reviewAt: string | null;
  reviewCompletedAt: string | null;
  organizationReview: unknown;
  planId: string | null;
};

export type WeekPlanWeekView = {
  today: string;
  timezone: string;
  weekStart: string;
  organization: WeekOrganizationRow | null;
  openDraft: { id: string; revision: number; payload: WeekPlanPayload; updatedAt: string } | null;
  previousWeekPayload: WeekPlanPayload | null;
  planningBaseline: { payload: WeekPlanPayload; capturedAt: string } | null;
  catalog: { available: AvailableAction[]; references: DraftReferenceView[] };
  registrableActionIds: string[];
};

export type SaveWeekOrganizationBody = {
  expectedRevision: number;
  commitments?: WeekPlanPayload['commitments'];
  rest?: WeekPlanPayload['rest'];
  actions?: { references?: WeekPlanPayload['references'] };
  spaces?: WeekPlanPayload['spaces'];
  obstacles?: WeekPlanPayload['obstacles'];
  acknowledgeChanged?: string[];
};

export type OrganizationReviewInput = {
  lived: string | null;
  improved: string | null;
  adjust: string | null;
  resultObservation: 'ACHIEVED' | 'PARTIAL' | 'NOT' | 'UNSURE' | null;
  prepareNext: 'CONTINUE' | 'NEW_PRIORITY' | 'DESIGN' | 'PAUSE' | null;
};

export async function fetchWeekPlanDraft(token: string): Promise<WeekPlanDraftView> {
  return send<WeekPlanDraftView>('/api/v1/journey/week-plans/draft', token);
}

export async function fetchWeekPlanEntry(token: string): Promise<WeekPlanEntryView> {
  return send<WeekPlanEntryView>('/api/v1/journey/week-plans/entry', token);
}

export async function fetchWeekPlanWeek(token: string, weekStart: string): Promise<WeekPlanWeekView> {
  return send<WeekPlanWeekView>(`/api/v1/journey/week-plans/weeks/${weekStart}`, token);
}

export async function saveWeekOrganization(
  token: string,
  weekStart: string,
  body: SaveWeekOrganizationBody,
): Promise<WeekPlanWeekView> {
  let res: Response;
  try {
    res = await fetchAuthed(token, `/api/v1/journey/week-plans/weeks/${weekStart}/organization`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(friendlyNetworkError(err, 'Sin conexión al guardar el ajuste. Inténtalo nuevamente.'));
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = typeof payload.code === 'string' ? payload.code : null;
    if (res.status === 409 && code === 'STALE_WEEK_PLAN') {
      throw new WeekPlanStaleError(payload as Record<string, unknown>);
    }
    const message = typeof payload.message === 'string' ? payload.message : 'No se guardó el ajuste.';
    const field = typeof payload.field === 'string' ? payload.field : null;
    const actionId = typeof payload.actionId === 'string' ? payload.actionId : null;
    const referenceStatus = parseReferenceStatus(payload.status);
    throw new WeekPlanApiError(message, res.status, code, { field, actionId, referenceStatus });
  }
  invalidateMemberSectionCache();
  return payload as WeekPlanWeekView;
}

export async function saveWeekOrganizationReview(
  token: string,
  weekStart: string,
  body: { review: OrganizationReviewInput; prepareDraft?: boolean },
): Promise<WeekPlanWeekView> {
  return send<WeekPlanWeekView>(`/api/v1/journey/week-plans/weeks/${weekStart}/organization-review`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export class WeekPlanStaleError extends JourneyApiError {
  readonly currentRevision: number;
  readonly draft: WeekPlanDraftView['draft'];

  constructor(body: Record<string, unknown>) {
    const message = typeof body.message === 'string' ? body.message : 'Esta semana cambió en otra pestaña.';
    super(message, 409, 'STALE_WEEK_PLAN', null, [], null);
    this.name = 'WeekPlanStaleError';
    this.currentRevision = typeof body.currentRevision === 'number' ? body.currentRevision : 0;
    this.draft = (body.draft as WeekPlanDraftView['draft']) ?? null;
  }
}

function parseReferenceStatus(value: unknown): ReferenceStatus | null {
  const ok = new Set(['AVAILABLE', 'CHANGED', 'PAUSED', 'ENDED', 'NOT_IN_WEEK', 'NOT_FOUND']);
  return typeof value === 'string' && ok.has(value) ? (value as ReferenceStatus) : null;
}

export type ConfirmWeekPlanBody = {
  expectedRevision: number;
  commandKey: string;
  territory?: PlanTerritory;
  reviewOn?: string;
  reviewTime?: string | null;
  reviewDurationMin?: number | null;
  continuePlanId?: string | null;
  newPriority?: boolean;
  actions?: { key: string; contentTags?: string[]; healthLimit?: string; conversation?: string }[];
  acknowledgeChanged?: string[];
};

export async function confirmWeekPlan(token: string, body: ConfirmWeekPlanBody): Promise<WeekPlanDraftView> {
  let res: Response;
  try {
    res = await fetchAuthed(token, '/api/v1/journey/week-plans/draft/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(friendlyNetworkError(err, 'Sin conexión al confirmar la semana. Inténtalo nuevamente.'));
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = typeof payload.code === 'string' ? payload.code : null;
    if (res.status === 409 && code === 'STALE_WEEK_PLAN') {
      throw new WeekPlanStaleError(payload as Record<string, unknown>);
    }
    const message = typeof payload.message === 'string' ? payload.message : 'No se pudo confirmar.';
    const field = typeof payload.field === 'string' ? payload.field : null;
    const scope = payload.scope === 'HEALTH' || payload.scope === 'CONVERSATION' ? payload.scope : null;
    const nextHref = typeof payload.nextHref === 'string' ? payload.nextHref : null;
    const alternatives = Array.isArray(payload.alternatives)
      ? payload.alternatives.filter((item: unknown): item is string => typeof item === 'string')
      : [];
    if (code === 'CLARIFICATION_REQUIRED' || code === 'RESTRICTED') {
      throw new JourneyApiError(message, res.status, code, nextHref, alternatives, scope);
    }
    throw new WeekPlanApiError(message, res.status, code, { field });
  }
  return payload as WeekPlanDraftView;
}

export async function saveWeekPlanDraft(token: string, body: SaveWeekPlanDraftBody): Promise<WeekPlanDraftView> {
  let res: Response;
  try {
    res = await fetchAuthed(token, '/api/v1/journey/week-plans/draft', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new Error(friendlyNetworkError(err, 'Sin conexión al guardar el borrador. Inténtalo nuevamente.'));
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = typeof payload.code === 'string' ? payload.code : null;
    if (res.status === 409 && code === 'STALE_WEEK_PLAN') {
      throw new WeekPlanStaleError(payload as Record<string, unknown>);
    }
    const message = typeof payload.message === 'string' ? payload.message : 'No se pudo guardar.';
    const field = typeof payload.field === 'string' ? payload.field : null;
    const actionId = typeof payload.actionId === 'string' ? payload.actionId : null;
    const referenceStatus = parseReferenceStatus(payload.status);
    throw new WeekPlanApiError(message, res.status, code, { field, actionId, referenceStatus });
  }
  invalidateMemberSectionCache();
  return payload as WeekPlanDraftView;
}

export function formatFocusArea(area: FocusArea): string {
  const map: Record<FocusArea, string> = {
    REST_BODY: 'Descanso y cuidado físico',
    TASKS: 'Tareas y responsabilidades',
    RELATIONSHIPS: 'Relaciones',
    MONEY: 'Dinero',
    PERSONAL_SPACE: 'Espacio personal de reflexión',
  };
  return map[area];
}

export function formatActionFrequency(action: AvailableAction): string {
  if (action.schedule.kind === 'FIXED') {
    const names = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
    if (action.schedule.days.length === 1) return `Los ${names[action.schedule.days[0]]}`;
    return action.schedule.days.map((d) => names[d]).join(', ');
  }
  const n = action.schedule.occasions;
  const min = action.minutesPerOccasion ? `, ${action.minutesPerOccasion} min` : '';
  return `${n} ${n === 1 ? 'vez' : 'veces'} por semana${min}`;
}

export function normalizeTitleForCompare(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findSimilarAvailableAction(title: string, catalog: AvailableAction[]): AvailableAction | null {
  const needle = normalizeTitleForCompare(title);
  if (!needle) return null;
  for (const row of catalog) {
    const hay = normalizeTitleForCompare(row.title);
    if (!hay) continue;
    if (hay === needle || hay.includes(needle) || needle.includes(hay)) return row;
  }
  return null;
}

export function conflictPayloadSummary(payload: WeekPlanPayload): string {
  const parts: string[] = [];
  if (payload.focus?.area) parts.push(formatFocusArea(payload.focus.area));
  const actionCount = payload.newActions.length + payload.references.length;
  if (actionCount > 0) parts.push(`${actionCount} ${actionCount === 1 ? 'acción' : 'acciones'}`);
  if (payload.obstacles.length > 0) parts.push(payload.obstacles.length === 1 ? 'un obstáculo' : `${payload.obstacles.length} obstáculos`);
  if (parts.length === 0) return 'sin contenido nuevo';
  return parts.join(', ');
}

export { JourneyApiError };
