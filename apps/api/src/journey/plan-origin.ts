import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';

export const PLAN_ORIGIN_KINDS = [
  'DIRECTION',
  'PURPOSE_COMPONENT',
  'IKIGAI_SESSION',
  'DAILY_REFLECTION',
] as const;

export type PlanOriginKind = (typeof PLAN_ORIGIN_KINDS)[number];

export type PlanOriginInput = {
  kind: PlanOriginKind;
  sourceId: string;
  versionId?: string | null;
};

export type PersistedPlanOrigin = {
  originKind: PlanOriginKind;
  originSourceId: string;
  originVersionId: string | null;
  originLabel: string;
  originCapturedText: string;
  originCapturedAt: Date;
};

export type PlanOriginView = {
  kind: PlanOriginKind;
  sourceId: string;
  versionId: string | null;
  label: string;
  capturedText: string;
  capturedAt: string;
  sourceStillCurrent: boolean;
  sourceAccessible: boolean;
  href: string | null;
};

const PURPOSE_LABELS: Record<string, string> = {
  heritage: 'Origen',
  origen: 'Origen',
  vision: 'Visión',
  values: 'Valores',
  valores: 'Valores',
  standards: 'Estándares',
  estandares: 'Estándares',
  identity: 'Identidad',
  identidad: 'Identidad',
  difficulties: 'Dificultades',
  dificultades: 'Dificultades',
  personality: 'Personalidad',
  personalidad: 'Personalidad',
  ikigai: 'IKIGAI',
  seal: 'Sello',
  sello: 'Sello',
};

function readDirectionStatement(content: unknown): string | null {
  if (!content || typeof content !== 'object') return null;
  const obj = content as Record<string, unknown>;
  if (typeof obj.statement === 'string' && obj.statement.trim()) return obj.statement.trim();
  if (obj.direction && typeof obj.direction === 'object') {
    const nested = obj.direction as Record<string, unknown>;
    if (typeof nested.statement === 'string' && nested.statement.trim()) return nested.statement.trim();
  }
  return null;
}

function readDepthText(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const recognized = obj.recognized && typeof obj.recognized === 'object' ? (obj.recognized as Record<string, unknown>) : null;
  if (recognized && typeof recognized.meaning === 'string' && recognized.meaning.trim()) {
    return recognized.meaning.trim();
  }
  const integrated = obj.integrated && typeof obj.integrated === 'object' ? (obj.integrated as Record<string, unknown>) : null;
  if (integrated && typeof integrated.change === 'string' && integrated.change.trim()) {
    return integrated.change.trim();
  }
  return null;
}

function readIkigaiSynthesis(snapshotPayload: unknown, draft: unknown): string | null {
  if (snapshotPayload && typeof snapshotPayload === 'object') {
    const res = snapshotPayload as {
      selectedHypothesisId?: string | null;
      hypotheses?: Array<{ id?: string; text?: string }>;
    };
    const hyps = Array.isArray(res.hypotheses) ? res.hypotheses : [];
    const primary = res.selectedHypothesisId
      ? hyps.find((h) => h.id === res.selectedHypothesisId)
      : hyps[0];
    if (primary?.text?.trim()) return primary.text.trim();
  }
  if (draft && typeof draft === 'object') {
    const d = draft as {
      selectedHypothesisId?: string | null;
      hypotheses?: Array<{ id?: string; text?: string }>;
    };
    const hyps = Array.isArray(d.hypotheses) ? d.hypotheses : [];
    const primary = d.selectedHypothesisId
      ? hyps.find((h) => h.id === d.selectedHypothesisId)
      : hyps[0];
    if (primary?.text?.trim()) return primary.text.trim();
  }
  return null;
}

export function parseOriginInput(raw: unknown): PlanOriginInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = typeof obj.kind === 'string' ? obj.kind.trim().toUpperCase() : '';
  const sourceId = typeof obj.sourceId === 'string' ? obj.sourceId.trim() : '';
  const versionId = typeof obj.versionId === 'string' && obj.versionId.trim() ? obj.versionId.trim() : null;
  if (!kind && !sourceId) return null;
  if (!(PLAN_ORIGIN_KINDS as readonly string[]).includes(kind) || !sourceId) {
    throw new BadRequestException('La referencia de origen no tiene un formato válido.');
  }
  return { kind: kind as PlanOriginKind, sourceId, versionId };
}

/**
 * Resolves and verifies plan origin strictly on the server for the authenticated owner.
 * Never trusts client-supplied text, date, or ownership.
 */
export async function resolveVerifiedPlanOrigin(
  prisma: PrismaService,
  userId: string,
  input: PlanOriginInput | null | undefined,
): Promise<PersistedPlanOrigin | null> {
  if (!input) return null;

  if (input.kind === 'DIRECTION') {
    const lookupId = input.versionId || input.sourceId;
    const rev = await prisma.purposeRevision.findFirst({
      where: { id: lookupId, userId },
    });
    if (!rev) {
      throw new ForbiddenException('La versión de dirección elegida no pertenece a esta cuenta.');
    }
    const text = readDirectionStatement(rev.content);
    if (!text) {
      throw new BadRequestException('Esa versión de dirección no tiene un texto guardado.');
    }
    return {
      originKind: 'DIRECTION',
      originSourceId: rev.id,
      originVersionId: rev.id,
      originLabel: `Mi dirección, versión ${rev.revision}`,
      originCapturedText: text.slice(0, 1000),
      originCapturedAt: rev.createdAt,
    };
  }

  if (input.kind === 'PURPOSE_COMPONENT') {
    const row = input.versionId
      ? await prisma.depthConfirmation.findFirst({ where: { id: input.versionId, userId } })
      : await prisma.depthConfirmation.findFirst({
          where: { userId, component: input.sourceId },
          orderBy: { createdAt: 'desc' },
        });
    if (!row) {
      throw new ForbiddenException('El componente de propósito elegido no pertenece a esta cuenta.');
    }
    const text = readDepthText(row.payload);
    if (!text) {
      throw new BadRequestException('Ese componente de propósito no tiene una reflexión guardada.');
    }
    const niceName = PURPOSE_LABELS[row.component.toLowerCase()] ?? row.component;
    return {
      originKind: 'PURPOSE_COMPONENT',
      originSourceId: row.component,
      originVersionId: row.id,
      originLabel: `Hoja de propósito, ${niceName}`,
      originCapturedText: text.slice(0, 1000),
      originCapturedAt: row.createdAt,
    };
  }

  if (input.kind === 'IKIGAI_SESSION') {
    const session = await prisma.ikigaiSession.findFirst({
      where: { id: input.sourceId, userId },
      include: { snapshots: { orderBy: { revision: 'desc' }, take: 1 } },
    });
    if (!session) {
      throw new ForbiddenException('La exploración de IKIGAI elegida no pertenece a esta cuenta.');
    }
    const latestSnap = session.snapshots[0] ?? null;
    const text = readIkigaiSynthesis(latestSnap?.payload, session.draft);
    if (!text) {
      throw new BadRequestException('Esa exploración de IKIGAI aún no tiene una síntesis guardada.');
    }
    return {
      originKind: 'IKIGAI_SESSION',
      originSourceId: session.id,
      originVersionId: latestSnap?.id ?? null,
      originLabel: 'Mi IKIGAI',
      originCapturedText: text.slice(0, 1000),
      originCapturedAt: latestSnap?.createdAt ?? session.completedAt ?? session.lastActivityAt,
    };
  }

  if (input.kind === 'DAILY_REFLECTION') {
    const ref = await prisma.dailyReflection.findFirst({
      where: { id: input.sourceId, userId },
    });
    if (!ref) {
      throw new ForbiddenException('La reflexión elegida no pertenece a esta cuenta.');
    }
    const text = ref.note?.trim();
    if (!text) {
      throw new BadRequestException('Esa reflexión no tiene un texto guardado.');
    }
    return {
      originKind: 'DAILY_REFLECTION',
      originSourceId: ref.id,
      originVersionId: ref.id,
      originLabel: `Reflexión del ${ref.day}`,
      originCapturedText: text.slice(0, 1000),
      originCapturedAt: ref.updatedAt,
    };
  }

  throw new BadRequestException('Tipo de referencia de origen no soportado.');
}

export async function presentPlanOrigin(
  prisma: PrismaService,
  userId: string,
  plan: {
    originKind: string | null;
    originSourceId: string | null;
    originVersionId: string | null;
    originLabel: string | null;
    originCapturedText: string | null;
    originCapturedAt: Date | null;
  },
): Promise<PlanOriginView | null> {
  if (!plan.originKind || !plan.originSourceId || !plan.originCapturedText) return null;
  const kind = plan.originKind as PlanOriginKind;
  let sourceAccessible = false;
  let sourceStillCurrent = true;
  let href: string | null = null;

  if (kind === 'DIRECTION') {
    const [latest, exact] = await Promise.all([
      prisma.purposeRevision.findFirst({ where: { userId }, orderBy: { revision: 'desc' }, select: { id: true } }),
      prisma.purposeRevision.findFirst({ where: { id: plan.originVersionId ?? plan.originSourceId, userId }, select: { id: true } }),
    ]);
    sourceAccessible = Boolean(exact);
    sourceStillCurrent = Boolean(latest && exact && latest.id === exact.id);
    href = sourceAccessible ? '/proposito' : null;
  } else if (kind === 'PURPOSE_COMPONENT') {
    const latest = await prisma.depthConfirmation.findFirst({
      where: { userId, component: plan.originSourceId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    sourceAccessible = Boolean(latest);
    sourceStillCurrent = Boolean(latest && (!plan.originVersionId || latest.id === plan.originVersionId));
    href = sourceAccessible ? '/proposito/hoja' : null;
  } else if (kind === 'IKIGAI_SESSION') {
    const session = await prisma.ikigaiSession.findFirst({
      where: { id: plan.originSourceId, userId },
      include: { snapshots: { orderBy: { revision: 'desc' }, take: 1, select: { id: true } } },
    });
    sourceAccessible = Boolean(session);
    const latestSnapId = session?.snapshots[0]?.id ?? null;
    sourceStillCurrent = Boolean(session && (!plan.originVersionId || latestSnapId === plan.originVersionId));
    href = session
      ? session.status === 'COMPLETED' || session.status === 'FOLLOW_UP'
        ? `/ikigai/s/${session.id}/resultado`
        : `/ikigai/s/${session.id}`
      : null;
  } else if (kind === 'DAILY_REFLECTION') {
    const ref = await prisma.dailyReflection.findFirst({
      where: { id: plan.originSourceId, userId },
      select: { id: true, note: true },
    });
    sourceAccessible = Boolean(ref);
    sourceStillCurrent = Boolean(ref && ref.note?.trim() === plan.originCapturedText.trim());
    href = sourceAccessible ? '/memoria?vista=historia&filtro=reflexiones' : null;
  }

  return {
    kind,
    sourceId: plan.originSourceId,
    versionId: plan.originVersionId,
    label: plan.originLabel ?? 'Referencia personal',
    capturedText: plan.originCapturedText,
    capturedAt: (plan.originCapturedAt ?? new Date()).toISOString(),
    sourceStillCurrent,
    sourceAccessible,
    href,
  };
}
