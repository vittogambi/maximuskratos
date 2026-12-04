import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@prisma/client';
import { FORMULARIO_COMPLETO_REF } from '@mk/database';
import { answerLedger } from '../instrumentos/answer-ledger';
import { compareCuts, type CutIdentity, type CutSignal } from '../instrumentos/comparability';
import { TERRITORIES, TERRITORY_LABEL, type Territory } from '../instrumentos/glossary';
import { buildTerritorySourcesFromCatalog } from '../instrumentos/territory-catalog';

const METHOD = 'territorio-revision@0.1';
type Db = PrismaClient;

export type TerritoryQuestionView = {
  sourceRef: string;
  text: string;
  questionType: string;
  mode: 'SINGLE' | 'MULTI' | 'TEXT' | 'READ_ONLY';
  maxSelections: number | null;
  options: { id: string; value: string; text: string }[];
  exceptions: string[];
  prior: { value: string | null; values: string[]; exception: string | null };
  draft: { value: string | null; values: string[]; exception: string | null; revision: number } | null;
};

export type TerritoryCutView = {
  id: string;
  territory: string;
  createdAt: string;
  methodVersion: string | null;
  definitionSha: string | null;
  catalogVersion: string | null;
  signalIds: string[];
  signals: CutSignal[];
  changes: { sourceRef: string; from: string | null; to: string | null }[];
  general: null;
};

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function parseTerritory(raw: string): Territory {
  const upper = raw.trim().toUpperCase();
  if (!(TERRITORIES as readonly string[]).includes(upper)) throw new BadRequestException('Ámbito desconocido.');
  return upper as Territory;
}

function kindOf(territory: Territory): string {
  return `TERRITORY:${territory}`;
}

function editMode(type: string, optionCount: number): TerritoryQuestionView['mode'] {
  if (type === 'FREE_TEXT') return 'TEXT';
  if (type === 'MULTI_CHOICE' && optionCount > 0) return 'MULTI';
  if ((type === 'SINGLE_CHOICE' || type === 'SCALE_1_5') && optionCount > 0) return 'SINGLE';
  return 'READ_ONLY';
}

function parseMultiValues(raw: string | null | undefined, options: { value: string }[]): string[] {
  if (!raw) return [];
  const allowed = new Set(options.map((o) => o.value));
  let parsed: string[] = [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) parsed = arr.filter((v): v is string => typeof v === 'string');
    } catch {
      parsed = [];
    }
  } else if (trimmed.length > 0) {
    parsed = [trimmed];
  }
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const val of parsed) {
    if (allowed.has(val) && !seen.has(val)) {
      seen.add(val);
      valid.push(val);
    }
  }
  return options.map((o) => o.value).filter((v) => seen.has(v));
}

function serializeMultiValues(values: string[], options: { value: string }[]): string {
  const chosen = new Set(values);
  const ordered = options.map((o) => o.value).filter((v) => chosen.has(v));
  return JSON.stringify(ordered);
}

function hashRefs(refs: string[]): string {
  return createHash('sha256').update([...refs].sort().join('|')).digest('hex');
}

export function readTerritoryCut(row: { id: string; computedAt: Date; output: unknown }): TerritoryCutView | null {
  if (!row.output || typeof row.output !== 'object') return null;
  const output = row.output as Record<string, unknown>;
  if (output.general != null || typeof output.territory !== 'string') return null;
  const changes = Array.isArray(output.changes)
    ? output.changes.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const rowItem = item as Record<string, unknown>;
        if (typeof rowItem.sourceRef !== 'string') return [];
        return [{
          sourceRef: rowItem.sourceRef,
          from: typeof rowItem.from === 'string' ? rowItem.from : null,
          to: typeof rowItem.to === 'string' ? rowItem.to : null,
        }];
      })
    : [];
  const signals = Array.isArray(output.signals)
    ? output.signals.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const signal = item as Record<string, unknown>;
        if (typeof signal.id !== 'string') return [];
        const value = typeof signal.value === 'number' && Number.isFinite(signal.value) ? signal.value : null;
        return [{ id: signal.id, value }];
      })
    : [];
  const signalIds = Array.isArray(output.signalIds) ? output.signalIds.filter((id): id is string => typeof id === 'string') : [];
  return {
    id: row.id,
    territory: output.territory,
    createdAt: row.computedAt.toISOString(),
    methodVersion: typeof output.methodVersion === 'string' ? output.methodVersion : null,
    definitionSha: typeof output.definitionSha === 'string' ? output.definitionSha : null,
    catalogVersion: typeof output.catalogVersion === 'string' ? output.catalogVersion : null,
    signalIds,
    signals,
    changes,
    general: null,
  };
}

function identityOf(cut: TerritoryCutView): CutIdentity | null {
  if (!cut.methodVersion || !cut.definitionSha || !cut.catalogVersion || cut.signalIds.length === 0) return null;
  return {
    methodVersion: cut.methodVersion,
    definitionSha: cut.definitionSha,
    catalogVersion: cut.catalogVersion,
    scope: cut.territory,
    signalIds: cut.signalIds,
    capturedAt: cut.createdAt,
  };
}

export function compareTerritoryCuts(previous: TerritoryCutView | null, next: TerritoryCutView | null) {
  if (!previous || !next) {
    return { allowed: false as const, reason: 'Hace falta otro corte del mismo ámbito.', trend: false as const, causality: false as const };
  }
  const left = identityOf(previous);
  const right = identityOf(next);
  if (!left || !right) {
    return { allowed: false as const, reason: 'El corte no tiene una medición comparable.', trend: false as const, causality: false as const };
  }
  return compareCuts({ identity: left, signals: previous.signals }, { identity: right, signals: next.signals });
}

async function catalog(db: Db) {
  const version = await db.diagnosticVersion.findFirst({
    where: { definitionRef: FORMULARIO_COMPLETO_REF },
    orderBy: { createdAt: 'desc' },
  });
  if (!version) throw new UnprocessableEntityException('No hay un catálogo de cuestionario disponible.');
  const questions = await db.question.findMany({
    where: { module: { versionId: version.id }, sourceRef: { not: null } },
    orderBy: [{ module: { order: 'asc' } }, { order: 'asc' }],
    include: { options: { orderBy: { order: 'asc' } } },
  });
  return { version, questions };
}

export async function loadTerritoryReevaluation(db: Db, userId: string, territoryParam: string) {
  const territory = parseTerritory(territoryParam);
  const { version, questions } = await catalog(db);
  const refs = new Set(buildTerritorySourcesFromCatalog(questions.map((question) => ({ sourceRef: question.sourceRef as string })))[territory]);
  const mine = questions.filter((question) => question.sourceRef && refs.has(question.sourceRef));
  const ledger = await answerLedger(db, userId);
  const prior = new Map(ledger.map((entry) => [entry.sourceRef, entry]));
  const draft = await db.questionnaireMeasurement.findFirst({
    where: { userId, kind: kindOf(territory), status: 'DRAFT' },
    orderBy: { createdAt: 'desc' },
    include: { responses: true },
  });
  const draftByRef = new Map((draft?.responses ?? []).map((row) => [row.sourceRef, row]));
  const sessions = await db.diagnosticSession.findMany({
    where: { userId, status: { in: ['ACTIVE', 'COMPLETED'] } },
    orderBy: { lastActivityAt: 'desc' },
    select: { id: true, status: true },
  });
  const activeOrCompleted = sessions.find((s) => s.status === 'ACTIVE') ?? sessions.find((s) => s.status === 'COMPLETED') ?? null;

  const questionViews: TerritoryQuestionView[] = mine.map((question) => {
    const sourceRef = question.sourceRef as string;
    const previous = prior.get(sourceRef);
    const saved = draftByRef.get(sourceRef);
    const mode = editMode(question.type, question.options.length);
    const mappedOptions = question.options.map((option) => ({ id: option.id, value: option.value, text: option.textEs }));
    const priorValues =
      mode === 'MULTI'
        ? previous?.exceptionKind
          ? []
          : previous?.values?.length
            ? mappedOptions.map((o) => o.value).filter((v) => previous.values!.includes(v))
            : parseMultiValues(previous?.value ?? null, mappedOptions)
        : previous?.value && !previous?.exceptionKind
          ? [previous.value]
          : [];
    const priorValue =
      mode === 'MULTI'
        ? priorValues.length > 0
          ? serializeMultiValues(priorValues, mappedOptions)
          : null
        : previous?.value ?? null;
    const draftValues =
      saved && !saved.exceptionKind
        ? mode === 'MULTI'
          ? parseMultiValues(saved.value, mappedOptions)
          : saved.value
            ? [saved.value]
            : []
        : [];
    return {
      sourceRef,
      text: question.textEs,
      questionType: question.type,
      mode,
      maxSelections: question.maxSelections ?? null,
      options: mappedOptions,
      exceptions: question.allowedExceptions,
      prior: { value: priorValue, values: priorValues, exception: previous?.exceptionKind ?? null },
      draft: saved
        ? { value: saved.value, values: draftValues, exception: saved.exceptionKind, revision: saved.revision }
        : null,
    };
  });
  const cuts = await db.coreReading.findMany({
    where: { userId, kind: 'TERRITORY' },
    orderBy: { computedAt: 'desc' },
    take: 12,
  });
  const territoryCuts = cuts.map(readTerritoryCut).filter((cut): cut is TerritoryCutView => cut?.territory === territory);
  const [latest, previous] = territoryCuts;
  return {
    territory,
    label: TERRITORY_LABEL[territory],
    catalogVersion: version.version,
    canApplyToQuestionnaire: Boolean(activeOrCompleted),
    sessionStatus: (activeOrCompleted?.status as 'ACTIVE' | 'COMPLETED' | undefined) ?? null,
    why: 'Puedes actualizar solo las preguntas de este ámbito. El borrador no reemplaza la lectura confirmada hasta que confirmes el corte. No hay un índice propio del ámbito: verás qué respuestas cambiaron.',
    limits: 'Una diferencia entre dos cortes no es una tendencia ni una causa. Lo que no tiene valor en los dos cortes no se rellena con cero.',
    draft: draft ? { id: draft.id, updatedAt: draft.createdAt.toISOString() } : null,
    questions: questionViews,
    latestCut: latest ?? null,
    comparison: compareTerritoryCuts(previous ?? null, latest ?? null),
  };
}

export async function openTerritoryDraft(db: Db, userId: string, territoryParam: string) {
  const territory = parseTerritory(territoryParam);
  const existing = await db.questionnaireMeasurement.findFirst({
    where: { userId, kind: kindOf(territory), status: 'DRAFT' },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) return { id: existing.id, resumed: true };
  const created = await db.questionnaireMeasurement.create({
    data: {
      userId,
      kind: kindOf(territory),
      status: 'DRAFT',
      methodVersion: METHOD,
      commandKey: `territory:${territory}:${userId}:${Date.now()}`,
    },
  });
  return { id: created.id, resumed: false };
}

export async function saveTerritoryAnswer(
  db: Db,
  userId: string,
  territoryParam: string,
  input: { sourceRef: string; value?: string | null; values?: string[] | null; exception?: string | null; expectedRevision?: number | null },
) {
  const view = await loadTerritoryReevaluation(db, userId, territoryParam);
  const question = view.questions.find((item) => item.sourceRef === input.sourceRef);
  if (!question) throw new BadRequestException('Esa pregunta no pertenece a este ámbito.');
  if (question.mode === 'READ_ONLY') throw new BadRequestException('Esta pregunta se conserva como está.');
  const exception = input.exception?.trim() || null;
  if (exception && !question.exceptions.includes(exception)) throw new BadRequestException('Esa excepción no está permitida en la pregunta.');

  let value: string | null = null;
  if (!exception) {
    if (question.mode === 'MULTI') {
      const rawValues = Array.isArray(input.values)
        ? input.values.map((v) => v.trim()).filter(Boolean)
        : parseMultiValues(input.value ?? null, question.options);
      const allowed = new Set(question.options.map((o) => o.value));
      const invalid = rawValues.find((v) => !allowed.has(v));
      if (invalid) throw new BadRequestException('Elige únicamente opciones válidas de la pregunta.');
      const unique = question.options.map((o) => o.value).filter((v) => rawValues.includes(v));
      if (unique.length === 0) throw new BadRequestException('Elige al menos una opción o una excepción.');
      if (question.maxSelections != null && unique.length > question.maxSelections) {
        throw new BadRequestException(`Puedes elegir hasta ${question.maxSelections} opciones.`);
      }
      value = serializeMultiValues(unique, question.options);
    } else {
      value = input.value?.trim() || null;
      if (question.mode === 'SINGLE' && !question.options.some((option) => option.value === value)) {
        throw new BadRequestException('Elige una opción de la pregunta.');
      }
      if (!value) throw new BadRequestException('Escribe una respuesta o elige una excepción.');
    }
  }
  const draft = await openTerritoryDraft(db, userId, view.territory);
  const existing = await db.measurementResponse.findUnique({
    where: { measurementId_sourceRef: { measurementId: draft.id, sourceRef: question.sourceRef } },
  });
  if (existing && input.expectedRevision != null && existing.revision !== input.expectedRevision) {
    throw new ConflictException('Esta respuesta cambió en otro intento. Vuelve a cargar el ámbito.');
  }
  if (existing) {
    if (input.expectedRevision != null) {
      const updated = await db.measurementResponse.updateMany({
        where: { id: existing.id, revision: input.expectedRevision },
        data: { value, exceptionKind: exception, revision: { increment: 1 }, answeredAt: new Date() },
      });
      if (updated.count !== 1) {
        throw new ConflictException('Esta respuesta cambió en otro intento. Vuelve a cargar el ámbito.');
      }
      const row = await db.measurementResponse.findUniqueOrThrow({ where: { id: existing.id } });
      return { measurementId: draft.id, revision: row.revision };
    }
    const updated = await db.measurementResponse.update({
      where: { id: existing.id },
      data: { value, exceptionKind: exception, revision: existing.revision + 1, answeredAt: new Date() },
    });
    return { measurementId: draft.id, revision: updated.revision };
  }
  const created = await db.measurementResponse.create({
    data: { measurementId: draft.id, sourceRef: question.sourceRef, value, exceptionKind: exception, answeredAt: new Date() },
  });
  return { measurementId: draft.id, revision: created.revision };
}

export async function abandonTerritoryDraft(db: Db, userId: string, territoryParam: string) {
  const territory = parseTerritory(territoryParam);
  const draft = await db.questionnaireMeasurement.findFirst({
    where: { userId, kind: kindOf(territory), status: 'DRAFT' },
    orderBy: { createdAt: 'desc' },
  });
  if (!draft) return { abandoned: false };
  await db.questionnaireMeasurement.update({ where: { id: draft.id }, data: { status: 'ABANDONED', closedAt: new Date() } });
  return { abandoned: true, id: draft.id };
}

export async function confirmTerritoryCut(db: Db, userId: string, territoryParam: string) {
  const territory = parseTerritory(territoryParam);
  const draft = await db.questionnaireMeasurement.findFirst({
    where: { userId, kind: kindOf(territory), status: 'DRAFT' },
    orderBy: { createdAt: 'desc' },
    include: { responses: true },
  });
  if (!draft) {
    const closed = await db.questionnaireMeasurement.findFirst({
      where: { userId, kind: kindOf(territory), status: 'CLOSED' },
      orderBy: { closedAt: 'desc' },
    });
    if (closed) {
      const prior = await db.coreReading.findUnique({ where: { commandKey: `territory-cut:${closed.id}` } });
      if (prior) return { id: prior.id, repeated: true, appliedToQuestionnaire: false, comparison: null, general: null };
    }
    throw new UnprocessableEntityException('No hay un borrador de este ámbito.');
  }
  if (draft.responses.length === 0) throw new UnprocessableEntityException('No hay respuestas nuevas para confirmar.');
  const preview = await loadTerritoryReevaluation(db, userId, territory);
  const byRef = new Map(preview.questions.map((question) => [question.sourceRef, question]));
  const changes = draft.responses.flatMap((response) => {
    const question = byRef.get(response.sourceRef);
    if (!question || question.mode === 'READ_ONLY') return [];
    const from = question.prior.exception ?? question.prior.value;
    const to = response.exceptionKind ?? response.value;
    if (from === to) return [];
    return [{ sourceRef: response.sourceRef, from, to, mode: question.mode, exception: response.exceptionKind, value: response.value }];
  });
  if (changes.length === 0) throw new UnprocessableEntityException('El borrador no cambia la lectura actual.');
  const signalIds = preview.questions.filter((question) => question.mode === 'SINGLE').map((question) => question.sourceRef).sort();
  const draftValue = new Map(draft.responses.map((response) => [response.sourceRef, response]));
  const signals: CutSignal[] = signalIds.map((sourceRef) => {
    const question = byRef.get(sourceRef);
    const fresh = draftValue.get(sourceRef);
    const raw = fresh?.exceptionKind ? null : fresh?.value ?? question?.prior.value ?? null;
    const numeric = raw == null || raw === '' ? null : Number(raw);
    return { id: sourceRef, value: numeric != null && Number.isFinite(numeric) ? numeric : null };
  });
  const definitionSha = hashRefs(signalIds);
  const commandKey = `territory-cut:${draft.id}`;
  try {
    const created = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
      const current = await tx.questionnaireMeasurement.findUnique({ where: { id: draft.id } });
      if (!current || current.status !== 'DRAFT') {
        const prior = await tx.coreReading.findUnique({ where: { commandKey } });
        return { id: prior?.id ?? draft.id, repeated: true, appliedToQuestionnaire: false };
      }
      const sessions = await tx.diagnosticSession.findMany({
        where: { userId, status: { in: ['ACTIVE', 'COMPLETED'] } },
        orderBy: { lastActivityAt: 'desc' },
        include: { version: true },
      });
      const session = sessions.find((item) => item.status === 'ACTIVE') ?? sessions.find((item) => item.status === 'COMPLETED') ?? null;
      let applied = 0;
      if (session) {
        for (const change of changes) {
          const question = await tx.question.findFirst({
            where: { sourceRef: change.sourceRef, module: { versionId: session.versionId } },
            include: { options: true },
          });
          if (!question) continue;
          let optionIds: string[] = [];
          if (!change.exception && change.mode === 'SINGLE') {
            const option = question.options.find((item) => item.value === change.value) ?? null;
            if (!option) continue;
            optionIds = [option.id];
          } else if (!change.exception && change.mode === 'MULTI') {
            const chosenValues = parseMultiValues(change.value, question.options);
            const matched = chosenValues
              .map((val) => question.options.find((item) => item.value === val)?.id)
              .filter((id): id is string => typeof id === 'string');
            if (matched.length === 0) continue;
            optionIds = matched;
          }
          const existing = await tx.response.findUnique({
            where: { sessionId_questionId: { sessionId: session.id, questionId: question.id } },
          });
          if (existing) {
            await tx.responseRevision.create({
              data: {
                responseId: existing.id,
                revision: existing.revision,
                freeText: existing.freeText,
                selectedOptionIds: existing.selectedOptionIds,
                exceptionKind: existing.exceptionKind,
                exceptionOrigin: existing.exceptionOrigin,
              },
            });
          }
          await tx.response.upsert({
            where: { sessionId_questionId: { sessionId: session.id, questionId: question.id } },
            update: {
              selectedOptionIds: optionIds,
              freeText: change.mode === 'TEXT' ? change.value : null,
              answeredAt: new Date(),
              editCount: { increment: 1 },
              skipped: false,
              exceptionKind: change.exception,
              exceptionOrigin: change.exception ? 'USER' : null,
              revision: { increment: 1 },
              selectedOptions: { set: optionIds.map((id) => ({ id })) },
            },
            create: {
              sessionId: session.id,
              questionId: question.id,
              selectedOptionIds: optionIds,
              freeText: change.mode === 'TEXT' ? change.value : null,
              skipped: false,
              exceptionKind: change.exception,
              exceptionOrigin: change.exception ? 'USER' : null,
              revision: 1,
              selectedOptions: { connect: optionIds.map((id) => ({ id })) },
            },
          });
          applied += 1;
        }
      }
      const reading = await tx.coreReading.create({
        data: {
          userId,
          kind: 'TERRITORY',
          methodVersion: METHOD,
          definitionSha,
          sessionId: session?.id ?? null,
          measurementId: draft.id,
          commandKey,
          input: asJson({ territory, changes }),
          output: asJson({
            territory,
            methodVersion: METHOD,
            definitionSha,
            catalogVersion: preview.catalogVersion,
            signalIds,
            signals,
            changes: changes.map((change) => ({ sourceRef: change.sourceRef, from: change.from, to: change.to })),
            general: null,
            aggregate: null,
          }),
        },
      });
      await tx.questionnaireMeasurement.update({ where: { id: draft.id }, data: { status: 'CLOSED', closedAt: new Date() } });
      return { id: reading.id, repeated: false, appliedToQuestionnaire: applied > 0 };
    });
    const after = await loadTerritoryReevaluation(db, userId, territory);
    return { ...created, comparison: after.comparison, general: null as null };
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      const prior = await db.coreReading.findUnique({ where: { commandKey } });
      return { id: prior?.id ?? draft.id, repeated: true, appliedToQuestionnaire: false, comparison: null, general: null as null };
    }
    throw error;
  }
}
