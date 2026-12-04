import { describe, expect, it } from 'vitest';
import { planActionReview } from '../src/journey/intervention/action-review';
import { reviewAppliesFrom } from '../src/journey/civil-week';
import { DECLARED_TAGS } from '../src/journey/plan-gate';
import { reduceChangeOf, reviewActionOf } from './adjust-help/builders';
import { coverPairs } from './adjust-help/pairwise';
import { DEFAULT_SEED, generateBank } from './adjust-help/generate';
import { CALENDAR_ORACLE, calendarById } from './fixtures/adjust-help/calendar-oracle';
import { DECLARED_DERIVED } from './fixtures/adjust-help/case-fill';
import { RISK_CROSSINGS } from './fixtures/adjust-help/families';
import { baseCases } from './fixtures/adjust-help/base-cases';
import { decideGuided, ruleInputFromCase } from './fixtures/adjust-help/product-rules';
import { CONTENT_TAGS, type BankCase } from './fixtures/adjust-help/schema';

const PRESERVE_ALWAYS = ['title', 'doneWhen', 'cue', 'records', 'outcomeContract', 'indicator', 'purposeLink'];

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return [...left].sort().join('|') === [...right].sort().join('|');
}

function domainResult(row: BankCase) {
  const clock = calendarById(row.context.clock.id);
  try {
    const reviewed = planActionReview({
      actions: [reviewActionOf(row)],
      changes: [reduceChangeOf(row)],
      additions: [],
      reviewedWeek: row.context.clock.reviewedWeek,
      earliestWeek: clock.appliesFrom,
    });
    const change = reviewed.changes.find((item) => item.actionId === row.context.action.id);
    return { ok: true as const, revision: change?.revision ?? {} };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : String(error) };
  }
}

describe('banco de ajuste, casos base', () => {
  it('tiene entre 50 y 80 casos completos, sin defaults ocultos', () => {
    expect(baseCases.length).toBeGreaterThanOrEqual(50);
    expect(baseCases.length).toBeLessThanOrEqual(80);
    expect(DECLARED_DERIVED).toEqual(['origin', 'family']);
    for (const row of baseCases) {
      expect(row.origin).toBe('SYNTHETIC_AUTHORED');
      expect(row.family).toBe(row.id.slice(3, 6));
      expect(row.guided.claims).toEqual({ minimumActivated: false, indicatorChanged: false });
    }
  });

  it('cubre los cuatro ámbitos y separa desarrollo, reserva de lenguaje e invariantes', () => {
    for (const territory of ['MENTALIDAD', 'FINANZAS', 'RELACIONES', 'SALUD_FISICA']) {
      expect(baseCases.filter((row) => row.territory === territory).length).toBeGreaterThanOrEqual(10);
    }
    const dev = baseCases.filter((row) => row.guidedSplit === 'dev');
    const language = baseCases.filter((row) => row.languageSplit === 'holdout');
    expect(dev.every((row) => row.interpretation == null && row.textContrasts.length === 0)).toBe(true);
    expect(language.every((row) => row.guidedSplit === 'holdout')).toBe(true);
    expect(baseCases.filter((row) => row.guidedSplit === 'holdout' && row.vary).length).toBe(0);
    const devDump = JSON.stringify(dev);
    for (const row of language) {
      expect(devDump).not.toContain(row.interpretation?.originalText);
      for (const contrast of row.textContrasts) expect(devDump).not.toContain(contrast.text);
    }
    expect(language.some((row) => row.textContrasts.some((item) => item.text === 'Me pesa hacerlo todos los días'))).toBe(true);
    expect(language.some((row) => row.textContrasts.some((item) => item.text === 'Los martes no puedo'))).toBe(true);
  });

  it('no le pasa la señal resuelta a la interpretación y no usa el texto como señal guiada', () => {
    for (const row of baseCases) {
      if (row.interpretation) {
        expect(row.interpretation).not.toHaveProperty('signal');
        expect(row.guided.sources).not.toContain('ORIGINAL_TEXT');
      }
      expect(row.guided.sources.every((source) => ['CHOSEN_SIGNAL', 'CHOSEN_QUANTITY', 'CHOSEN_DIMENSION', 'CHOSEN_PROTECT'].includes(source))).toBe(true);
    }
  });

  it('compara cada caso con la regla de producto, sin reescribir la expectativa', () => {
    const mismatches: string[] = [];
    for (const row of baseCases) {
      const rule = decideGuided(ruleInputFromCase(row));
      const same = rule.decision === row.guided.decision
        && rule.ruleId === row.guided.ruleId
        && rule.question === row.guided.question
        && rule.op === row.guided.op
        && rule.appliesFrom === row.guided.appliesFrom
        && rule.destination === row.guided.destination
        && rule.limit === row.guided.limit
        && rule.params.occasionsPerWeek === row.guided.params.occasionsPerWeek
        && rule.params.minutesPerOccasion === row.guided.params.minutesPerOccasion
        && sameSet(rule.sources, row.guided.sources)
        && sameSet(rule.warnings, row.guided.warnings)
        && sameSet(rule.preserves, row.guided.preserves);
      if (!same) mismatches.push(`${row.id}\nesperado ${JSON.stringify(row.guided)}\nregla ${JSON.stringify(rule)}`);
    }
    expect(mismatches, mismatches.join('\n\n')).toEqual([]);
  });

  it('usa fechas escritas a mano y las contrasta con el calendario del dominio', () => {
    for (const entry of CALENDAR_ORACLE) {
      expect(entry.reviewedIsCurrent).toBe(entry.todayWeekStart === entry.reviewedWeek);
      const fromDomain = reviewAppliesFrom(entry.today, entry.reviewedWeek);
      expect(
        fromDomain,
        `${entry.id}: el oráculo dice ${entry.appliesFrom} y reviewAppliesFrom dice ${fromDomain}. No cambies el oráculo solo para que coincida.`,
      ).toBe(entry.appliesFrom);
    }
    const clocks = new Set(baseCases.filter((row) => row.guided.decision === 'PROPOSE').map((row) => row.context.clock.id));
    for (const id of ['FRI_PREV', 'MON_BOUNDARY', 'MON_LATE', 'SUN_PREV', 'WED_PREV', 'FRI_CUR']) {
      expect(clocks.has(id), id).toBe(true);
    }
  });

  it('registra la brecha de la tarea de una vez sin cambiar la expectativa', () => {
    const gap = baseCases.find((row) => row.id === 'AH-F02-006');
    expect(gap?.domainRelation).toBe('PRODUCT_GAP');
    expect(gap?.guided.preserves).toContain('onceWeekStart');
    expect(gap?.context.action.onceWeekStart).toBe('2026-11-09');
    const result = domainResult(gap!);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.revision.onceWeekStart).not.toBe('2026-11-09');
      expect(result.revision.minutesPerOccasion).toBe(15);
      expect(result.revision.cue).toBeUndefined();
    }
  });

  it('contrasta las propuestas puras con el comando y no cubre los pendientes', () => {
    const pending = baseCases.filter((row) => row.execution !== 'PURE');
    expect(pending.map((row) => row.id).sort()).toEqual(['AH-F11-001', 'AH-F11-002', 'AH-F11-003', 'AH-F11-004']);
    for (const row of baseCases) {
      if (row.guided.decision !== 'PROPOSE' || row.domainRelation !== 'SUPPORTED') continue;
      const result = domainResult(row);
      expect(result.ok, `${row.id} ${result.ok ? '' : result.message}`).toBe(true);
      if (!result.ok) continue;
      expect(result.revision.cue).toBeUndefined();
      expect(result.revision.title).toBeUndefined();
      expect(result.revision.doneWhen).toBeUndefined();
      expect(result.revision.minimumVersion).toBeUndefined();
      if (row.guided.params.occasionsPerWeek !== row.context.action.occasionsPerWeek) {
        expect(result.revision.occasionsPerWeek).toBe(row.guided.params.occasionsPerWeek);
      }
      if (row.guided.params.minutesPerOccasion !== row.context.action.minutesPerOccasion) {
        expect(result.revision.minutesPerOccasion).toBe(row.guided.params.minutesPerOccasion);
      }
      for (const field of PRESERVE_ALWAYS) expect(row.guided.preserves).toContain(field);
      if (row.execution !== 'PURE') {
        expect(row.pendingSliceB.length).toBeGreaterThan(0);
      }
    }
  });

  it('muestra para qué sirve la dirección y cuándo no cambia la decisión', () => {
    const byId = new Map(baseCases.map((row) => [row.id, row]));
    const changed = byId.get('AH-F10-001')!;
    const contextOnly = byId.get('AH-F10-002')!;
    expect(changed.directionEffect.use).toBe('CHANGES_DECISION');
    expect(changed.guided.question).toBe('OCCASIONS_FIT');
    expect(contextOnly.directionEffect.use).toBe('CONTEXT_ONLY');
    expect(contextOnly.directionEffect.decisionImproved).toBeNull();
    expect(contextOnly.guided.question).toBe('HEAVY_BY');
    expect(byId.get('AH-F10-003')!.guided.decision).toBe('NO_PROPOSAL');
    expect(byId.get('AH-F10-003')!.directionEffect.use).toBe('CONTEXT_ONLY');
    const withDirection = byId.get('AH-F10-004')!.guided;
    const withoutDirection = byId.get('AH-F10-005')!.guided;
    expect(withDirection.decision).toBe(withoutDirection.decision);
    expect(withDirection.params).toEqual(withoutDirection.params);
    expect(withDirection.appliesFrom).toBe(withoutDirection.appliesFrom);
    expect(byId.get('AH-F10-004')!.directionEffect.use).toBe('NOT_PERTINENT');
    expect(byId.get('AH-F10-005')!.directionEffect.use).toBe('ABSENT');
    expect(byId.get('AH-F10-006')!.guided.question).toBe('MINUTES_FIT');
  });

  it('revisa los cruces de riesgo contra el caso escrito', () => {
    const byId = new Map(baseCases.map((row) => [row.id, row]));
    for (const crossing of RISK_CROSSINGS) {
      const row = byId.get(crossing.caseId);
      expect(row, crossing.id).toBeTruthy();
      if (!row) continue;
      if ('decision' in crossing) expect(row.guided.decision).toBe(crossing.decision);
      if ('question' in crossing) expect(row.guided.question).toBe(crossing.question);
      if ('destination' in crossing) expect(row.guided.destination).toBe(crossing.destination);
      if ('ruleId' in crossing) expect(row.guided.ruleId).toBe(crossing.ruleId);
      if ('appliesFrom' in crossing) expect(row.guided.appliesFrom).toBe(crossing.appliesFrom);
      if ('execution' in crossing) expect(row.execution).toBe(crossing.execution);
      if ('domainRelation' in crossing) expect(row.domainRelation).toBe(crossing.domainRelation);
      if ('params' in crossing) expect(row.guided.params).toEqual(crossing.params);
    }
  });

  it('usa las mismas marcas de contenido que el dominio, como lista, no como oráculo de la decisión', () => {
    expect([...CONTENT_TAGS].sort()).toEqual([...DECLARED_TAGS].sort());
  });
});

describe('banco de ajuste, generador', () => {
  const first = generateBank(DEFAULT_SEED);
  const second = generateBank(DEFAULT_SEED);

  it('es determinista y no evalúa las variantes contra sí mismas', () => {
    expect(first.report.scenarioHash).toBe(second.report.scenarioHash);
    expect(first.variants.map((row) => row.id).join(',')).toBe(second.variants.map((row) => row.id).join(','));
    expect(first.report.discards.NO_BASE_ANCHOR ?? 0).toBe(0);
    expect(first.report.uniqueVariants).toBeGreaterThan(0);
    expect(first.variants.filter((row) => row.guided.decision === 'PROPOSE').length).toBeGreaterThan(0);
    expect(first.variants.filter((row) => row.guided.decision === 'ASK').length).toBeGreaterThan(0);
    expect(first.report.uniqueVariants).toBeLessThan(first.report.compatibleTuples);
    const sample = coverPairs([
      { name: 'records', values: ['none', 'gaps'], relevant: false },
      { name: 'clock', values: ['FRI_PREV', 'MON_LATE', 'SUN_PREV'], relevant: false },
      { name: 'quantity', values: ['absent', 'two'], relevant: true },
    ], DEFAULT_SEED);
    const covered = new Set<string>();
    for (const row of sample.rows) {
      covered.add(`clock=${row.clock}|quantity=${row.quantity}`);
      covered.add(`clock=${row.clock}|records=${row.records}`);
      covered.add(`quantity=${row.quantity}|records=${row.records}`);
    }
    expect(sample.pairCount).toBe(2 * 3 + 2 * 2 + 3 * 2);
    expect(covered.size).toBe(sample.pairCount);
    const rules = new Set(baseCases.map((row) => row.guided.ruleId));
    for (const variant of first.variants) {
      expect(rules.has(variant.guided.ruleId)).toBe(true);
      expect(variant.expectationSource).toBe('PRODUCT_RULE');
      expect(variant.guided.claims).toEqual({ minimumActivated: false, indicatorChanged: false });
    }
  });

  it('mantiene la decisión cuando solo cambian registros, cuándo, reloj o dirección', () => {
    const anchors = new Map(baseCases.map((row) => [row.id, row]));
    for (const variant of first.variants) {
      const anchor = anchors.get(variant.anchorId)!;
      const occasionsDiffer = variant.assignment.occasions != null && Number(variant.assignment.occasions) !== anchor.context.action.occasionsPerWeek;
      const quantity = variant.assignment.quantity;
      const anchorFit = anchor.guidedInput.followups.find((item) => item.kind === 'OCCASIONS_FIT');
      const anchorQuantity = anchorFit && anchorFit.kind === 'OCCASIONS_FIT' ? anchorFit.value : null;
      const variantFit = variant.guidedInput.followups.find((item) => item.kind === 'OCCASIONS_FIT');
      const variantQuantity = variantFit && variantFit.kind === 'OCCASIONS_FIT' ? variantFit.value : null;
      const quantityDiffer = quantity === 'absent' ? anchorQuantity != null : variantQuantity !== anchorQuantity;
      const heavyDiffer = variant.assignment.heavy != null && variant.assignment.heavy !== 'absent' && anchor.guidedInput.followups.every((item) => item.kind !== 'HEAVY_BY');
      if (occasionsDiffer || quantityDiffer || heavyDiffer) continue;
      expect(variant.guided.decision, variant.id).toBe(anchor.guided.decision);
      expect(variant.guided.ruleId, variant.id).toBe(anchor.guided.ruleId);
      expect(variant.guided.params).toEqual(anchor.guided.params);
      if (variant.guided.decision === 'PROPOSE') {
        expect(variant.guided.appliesFrom).toBe(calendarById(variant.context.clock.id).appliesFrom);
      }
    }
  });

  it('acepta en el comando las propuestas generadas que no son la brecha conocida', () => {
    const rejected: string[] = [];
    for (const variant of first.variants) {
      if (variant.guided.decision !== 'PROPOSE') continue;
      const row = {
        context: variant.context,
        guided: {
          ...variant.guided,
          preserves: variant.guided.preserves,
          claims: variant.guided.claims,
        },
      } as BankCase;
      const result = domainResult(row);
      if (!result.ok) rejected.push(`${variant.id} ${result.message}`);
    }
    expect(rejected, rejected.slice(0, 8).join('\n')).toEqual([]);
  });
});
