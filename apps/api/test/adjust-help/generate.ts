import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calendarById } from '../fixtures/adjust-help/calendar-oracle';
import { baseCases } from '../fixtures/adjust-help/base-cases';
import {
  CUE_VARIANTS,
  DIRECTION_VARIANTS,
  DISCARD_PROBES,
  HEAVY_VARIANTS,
  OCCASION_VARIANTS,
  PURE_CLOCKS,
  QUANTITY_VARIANTS,
  RECORD_PATTERNS,
  RISK_CROSSINGS,
} from '../fixtures/adjust-help/families';
import { decideGuided, ruleInputFromCase, type RuleDecision } from '../fixtures/adjust-help/product-rules';
import type { BankCase, DirectionState, WeekCounts } from '../fixtures/adjust-help/schema';
import { coverPairs, type Assignment, type Dimension } from './pairwise';

export const GENERATOR_VERSION = 'adjust-help-bank@1';
export const DEFAULT_SEED = 20261120;

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_OUT = resolve(HERE, '../artifacts/adjust-help');

const EMPTY_WEEK: WeekCounts = {
  done: 0, notDone: 0, noInformation: 0, excepted: 0, upcoming: 0, closed: false, laterClose: false,
};

export type Variant = {
  id: string;
  anchorId: string;
  assignment: Assignment;
  relevantChanged: boolean;
  context: BankCase['context'];
  guidedInput: BankCase['guidedInput'];
  guided: RuleDecision;
  directionEffect: BankCase['directionEffect'];
  expectationSource: 'PRODUCT_RULE';
};

export type Discard = { anchorId: string; reason: string; assignment: Assignment };

export type BankReport = {
  generatorVersion: string;
  seed: number;
  base: {
    total: number;
    dev: number;
    holdoutGuided: number;
    holdoutLanguage: number;
    holdoutGuidedWithoutText: number;
    pure: number;
    pendingHttp: number;
    pendingBrowser: number;
    byTerritory: Record<string, number>;
    byFamily: Record<string, number>;
    withoutVariants: string[];
    ruleSplit: { dev: string[]; holdout: string[] };
  };
  compatibleTuples: number;
  generatedBeforeDedup: number;
  uniqueVariants: number;
  duplicateVariants: number;
  duplicateOfBase: number;
  discards: Record<string, number>;
  pairSlots: number;
  pairSlotsCovered: number;
  riskCrossings: { id: string; caseId: string; note: string }[];
  neutralDimensions: string[];
  relevantDimensions: string[];
  scenarioHash: string;
};

function dimensionsFor(anchor: BankCase): Dimension[] {
  const dims: Dimension[] = [
    { name: 'records', values: RECORD_PATTERNS, relevant: false },
    { name: 'cue', values: CUE_VARIANTS, relevant: false },
    { name: 'clock', values: PURE_CLOCKS, relevant: false },
  ];
  if (anchor.directionEffect.use === 'ABSENT' || anchor.directionEffect.use === 'NOT_PERTINENT') {
    dims.push({ name: 'direction', values: DIRECTION_VARIANTS, relevant: false });
  }
  const weeklyTime = anchor.context.action.kind === 'WEEKLY'
    && anchor.guidedInput.signal === 'TIME_SHORT'
    && !anchor.guidedInput.followups.some((item) => item.kind === 'PROTECT_NOW');
  if (weeklyTime) {
    dims.push({ name: 'occasions', values: OCCASION_VARIANTS, relevant: true });
    dims.push({ name: 'quantity', values: QUANTITY_VARIANTS, relevant: true });
  }
  if (anchor.guidedInput.signal === 'TOO_HEAVY' && anchor.guidedInput.followups.length === 0) {
    dims.push({ name: 'heavy', values: HEAVY_VARIANTS, relevant: true });
  }
  return dims;
}

function product(dimensions: Dimension[]): number {
  return dimensions.reduce((total, dimension) => total * dimension.values.length, 1);
}

function applyRecords(cap: number, pattern: string): WeekCounts {
  if (pattern === 'some-done') {
    const done = Math.max(1, Math.floor(cap / 2));
    return { ...EMPTY_WEEK, done: Math.min(done, cap), notDone: Math.max(0, cap - Math.min(done, cap)) };
  }
  if (pattern === 'all-not-done') return { ...EMPTY_WEEK, notDone: cap };
  if (pattern === 'gaps') return { ...EMPTY_WEEK, noInformation: cap };
  return { ...EMPTY_WEEK };
}

function directionState(value: string): DirectionState {
  if (value === 'linked') {
    return { status: 'CONFIRMADO', linkKind: 'DIRECT', changedSinceLink: false, statement: 'Una dirección sintética de prueba' };
  }
  if (value === 'changed') {
    return { status: 'CONFIRMADO', linkKind: 'PROTECTIVE', changedSinceLink: true, statement: 'Una dirección sintética anterior' };
  }
  return { status: 'NONE', linkKind: null, changedSinceLink: false, statement: null };
}

export function applyAssignment(anchor: BankCase, assignment: Assignment): { ok: true; row: BankCase } | { ok: false; reason: string } {
  if (assignment.clock === 'NOT_IN_ORACLE') return { ok: false, reason: 'UNSPECIFIED_CALENDAR' };
  if (assignment.quantity === 'zero') return { ok: false, reason: 'INCOMPATIBLE_QUANTITY' };
  const row = structuredClone(anchor);
  if (assignment.occasions) row.context.action.occasionsPerWeek = Number(assignment.occasions);
  const cap = row.context.action.kind === 'WEEKLY' ? row.context.action.occasionsPerWeek ?? 1 : 1;
  if (assignment.records) row.context.week = applyRecords(cap, assignment.records);
  if (assignment.cue === 'jueves') row.context.action.cue = 'Jueves al cerrar';
  if (assignment.cue === 'martes') row.context.action.cue = 'Martes';
  if (assignment.cue === 'none') row.context.action.cue = null;
  if (assignment.clock) {
    const clock = calendarById(assignment.clock);
    row.context.clock = { id: clock.id, today: clock.today, reviewedWeek: clock.reviewedWeek };
  }
  if (assignment.direction) {
    row.context.direction = directionState(assignment.direction);
    row.directionEffect = assignment.direction === 'absent'
      ? { use: 'ABSENT', decisionImproved: null, evidence: null }
      : { use: 'NOT_PERTINENT', decisionImproved: null, evidence: null };
  }
  if (assignment.quantity) {
    row.guidedInput.followups = row.guidedInput.followups.filter((item) => item.kind !== 'OCCASIONS_FIT' && item.kind !== 'MINUTES_FIT');
    const occasions = row.context.action.occasionsPerWeek ?? 1;
    if (assignment.quantity === 'two') row.guidedInput.followups.push({ kind: 'OCCASIONS_FIT', value: 2 });
    if (assignment.quantity === 'equal') row.guidedInput.followups.push({ kind: 'OCCASIONS_FIT', value: occasions });
    if (assignment.quantity === 'above') row.guidedInput.followups.push({ kind: 'OCCASIONS_FIT', value: occasions + 1 });
  }
  if (assignment.heavy) {
    row.guidedInput.followups = row.guidedInput.followups.filter((item) => item.kind !== 'HEAVY_BY');
    if (assignment.heavy === 'times') row.guidedInput.followups.push({ kind: 'HEAVY_BY', value: 'TIMES' });
    if (assignment.heavy === 'minutes') row.guidedInput.followups.push({ kind: 'HEAVY_BY', value: 'MINUTES' });
    if (assignment.heavy === 'action') row.guidedInput.followups.push({ kind: 'HEAVY_BY', value: 'ACTION' });
  }
  return { ok: true, row };
}

function variantId(anchorId: string, assignment: Assignment): string {
  const canonical = JSON.stringify(Object.entries(assignment).sort(([a], [b]) => a.localeCompare(b)));
  const hash = createHash('sha1').update(`${anchorId}|${canonical}`).digest('hex').slice(0, 10);
  return `AHV-${anchorId.slice(3)}-${hash}`;
}

function fingerprint(row: BankCase): string {
  return JSON.stringify({
    context: row.context,
    guidedInput: row.guidedInput,
  });
}

function guidedFingerprint(row: Pick<BankCase, 'context' | 'guidedInput'>): string {
  return JSON.stringify(decideGuided(ruleInputFromCase(row)));
}

export function generateBank(seed = DEFAULT_SEED): {
  variants: Variant[];
  discards: Discard[];
  report: BankReport;
} {
  const anchoredRules = new Set(baseCases.map((row) => row.guided.ruleId));
  const baseFingerprints = new Set(baseCases.map(fingerprint));
  const seen = new Set<string>();
  const variants: Variant[] = [];
  const discards: Discard[] = [];
  let compatibleTuples = 0;
  let generatedBeforeDedup = 0;
  let duplicateVariants = 0;
  let duplicateOfBase = 0;
  let pairSlots = 0;
  const discardCounts: Record<string, number> = {};
  const countDiscard = (reason: string) => { discardCounts[reason] = (discardCounts[reason] ?? 0) + 1; };

  for (const anchor of baseCases) {
    if (!anchor.vary || anchor.guidedSplit !== 'dev' || anchor.execution !== 'PURE') continue;
    const dimensions = dimensionsFor(anchor);
    compatibleTuples += product(dimensions);
    const covered = coverPairs(dimensions, seed + anchor.id.length);
    pairSlots += covered.pairCount;
    const assignments = covered.rows;
    for (const probe of DISCARD_PROBES) {
      if (probe.name === 'quantity' && !dimensions.some((dimension) => dimension.name === 'quantity')) continue;
      const probeAssignment: Assignment = {};
      for (const dimension of dimensions) probeAssignment[dimension.name] = dimension.values[0]!;
      probeAssignment[probe.name] = probe.value;
      const probed = applyAssignment(anchor, probeAssignment);
      if (probed.ok) throw new Error(`La sonda ${probe.reason} no fue descartada en ${anchor.id}`);
      discards.push({ anchorId: anchor.id, reason: probed.reason, assignment: probeAssignment });
      countDiscard(probed.reason);
    }
    for (const assignment of assignments) {
      generatedBeforeDedup += 1;
      const applied = applyAssignment(anchor, assignment);
      if (!applied.ok) {
        discards.push({ anchorId: anchor.id, reason: applied.reason, assignment });
        countDiscard(applied.reason);
        continue;
      }
      const decision = decideGuided(ruleInputFromCase(applied.row));
      if (!anchoredRules.has(decision.ruleId)) {
        discards.push({ anchorId: anchor.id, reason: 'NO_BASE_ANCHOR', assignment });
        countDiscard('NO_BASE_ANCHOR');
        continue;
      }
      const print = fingerprint(applied.row);
      if (baseFingerprints.has(print)) {
        duplicateOfBase += 1;
        countDiscard('DUPLICATE_OF_BASE');
        continue;
      }
      if (seen.has(print)) {
        duplicateVariants += 1;
        countDiscard('DUPLICATE_VARIANT');
        continue;
      }
      seen.add(print);
      const relevantChanged = decision.decision !== anchor.guided.decision || decision.ruleId !== anchor.guided.ruleId;
      variants.push({
        id: variantId(anchor.id, assignment),
        anchorId: anchor.id,
        assignment,
        relevantChanged,
        context: applied.row.context,
        guidedInput: applied.row.guidedInput,
        guided: decision,
        directionEffect: applied.row.directionEffect,
        expectationSource: 'PRODUCT_RULE',
      });
    }
  }

  const byTerritory: Record<string, number> = {};
  const byFamily: Record<string, number> = {};
  for (const row of baseCases) {
    byTerritory[row.territory] = (byTerritory[row.territory] ?? 0) + 1;
    byFamily[row.family] = (byFamily[row.family] ?? 0) + 1;
  }
  const scenarioHash = createHash('sha1').update(variants.map((row) => `${row.id}:${guidedFingerprint(row)}`).join('\n')).digest('hex');
  const report: BankReport = {
    generatorVersion: GENERATOR_VERSION,
    seed,
    base: {
      total: baseCases.length,
      dev: baseCases.filter((row) => row.guidedSplit === 'dev').length,
      holdoutGuided: baseCases.filter((row) => row.guidedSplit === 'holdout').length,
      holdoutLanguage: baseCases.filter((row) => row.languageSplit === 'holdout').length,
      holdoutGuidedWithoutText: baseCases.filter((row) => row.guidedSplit === 'holdout' && row.languageSplit == null).length,
      pure: baseCases.filter((row) => row.execution === 'PURE').length,
      pendingHttp: baseCases.filter((row) => row.execution === 'PENDING_HTTP').length,
      pendingBrowser: baseCases.filter((row) => row.execution === 'PENDING_BROWSER').length,
      byTerritory,
      byFamily,
      withoutVariants: baseCases.filter((row) => !row.vary).map((row) => row.id),
      ruleSplit: {
        dev: [...new Set(baseCases.filter((row) => row.guidedSplit === 'dev').map((row) => row.guided.ruleId))].sort(),
        holdout: [...new Set(baseCases.filter((row) => row.guidedSplit === 'holdout').map((row) => row.guided.ruleId))].sort(),
      },
    },
    compatibleTuples,
    generatedBeforeDedup,
    uniqueVariants: variants.length,
    duplicateVariants,
    duplicateOfBase,
    discards: discardCounts,
    pairSlots,
    pairSlotsCovered: pairSlots,
    riskCrossings: RISK_CROSSINGS.map((row) => ({ id: row.id, caseId: row.caseId, note: row.note })),
    neutralDimensions: ['records', 'cue', 'clock', 'direction'],
    relevantDimensions: ['occasions', 'quantity', 'heavy'],
    scenarioHash,
  };
  return { variants, discards, report };
}

export function renderReport(report: BankReport): string {
  const discardLines = Object.entries(report.discards).map(([reason, count]) => `- ${reason}: ${count}`).join('\n');
  return [
    '# Cobertura del banco de ajuste',
    '',
    `Generador ${report.generatorVersion}. Semilla ${report.seed}.`,
    'Las 2000 a 5000 variantes eran un objetivo ilustrativo. Este informe publica el espacio compatible y el cubrimiento de pares, sin duplicar filas para alcanzar esa cifra.',
    '',
    '## Casos base',
    '',
    `- Total: ${report.base.total}`,
    `- Desarrollo guiado: ${report.base.dev}`,
    `- Reserva guiada: ${report.base.holdoutGuided}`,
    `- Reserva de lenguaje: ${report.base.holdoutLanguage}`,
    `- Reserva guiada sin texto: ${report.base.holdoutGuidedWithoutText}`,
    `- Puros: ${report.base.pure}`,
    `- Pendientes de HTTP: ${report.base.pendingHttp}. No cuentan como cobertura de funciones puras.`,
    `- Pendientes de navegador: ${report.base.pendingBrowser}. No cuentan como cobertura de funciones puras.`,
    `- Sin variantes: ${report.base.withoutVariants.length}`,
    '',
    'Regla de separación: un caso con texto es reserva de lenguaje y reserva guiada. Sus contrastes no entran a desarrollo. Las invariantes se ejecutan sobre los dos conjuntos. Las variantes de redacción no cuentan como comprensión, porque la ayuda guiada no lee el texto.',
    '',
    `Reglas en desarrollo: ${report.base.ruleSplit.dev.join(', ')}`,
    '',
    `Reglas que también aparecen en reserva: ${report.base.ruleSplit.holdout.join(', ')}`,
    '',
    '## Territorios',
    '',
    ...Object.entries(report.base.byTerritory).map(([key, count]) => `- ${key}: ${count}`),
    '',
    '## Generación',
    '',
    `- Combinaciones compatibles, contadas y no generadas todas: ${report.compatibleTuples}`,
    `- Filas del cubrimiento de pares, antes de quitar duplicados: ${report.generatedBeforeDedup}`,
    `- Variantes únicas: ${report.uniqueVariants}`,
    `- Duplicados de otra variante: ${report.duplicateVariants}`,
    `- Duplicados de un caso base: ${report.duplicateOfBase}`,
    `- Pares compatibles: ${report.pairSlots}`,
    `- Pares cubiertos por el cubrimiento voraz: ${report.pairSlotsCovered}. El generador no sigue si falta un par. No es el producto de ${report.compatibleTuples} combinaciones.`,
    '',
    'Dimensiones neutrales, que no deben cambiar la decisión: registros, cuándo escrito, reloj dentro del oráculo y dirección guardada.',
    'Dimensiones que sí pueden cambiar la decisión: veces por semana, cantidad declarada y dimensión de «me pesa».',
    '',
    '## Descartes',
    '',
    discardLines || '- ninguno',
    '',
    '## Cruces de riesgo',
    '',
    ...report.riskCrossings.map((row) => `- ${row.id} → ${row.caseId}: ${row.note}`),
    '',
    `Huella de variantes: ${report.scenarioHash}`,
    '',
    'Los casos de decisión pendiente y de cierre de semana están marcados para HTTP o navegador. Este generador no los cuenta como cubiertos.',
    '',
  ].join('\n');
}

function writeOutputs(outDir: string, variants: Variant[], report: BankReport): void {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'scenarios.jsonl'), variants.map((row) => JSON.stringify(row)).join('\n') + (variants.length ? '\n' : ''));
  writeFileSync(resolve(outDir, 'manifest.json'), JSON.stringify({
    generatorVersion: report.generatorVersion,
    seed: report.seed,
    scenarioHash: report.scenarioHash,
    ids: variants.map((row) => ({ id: row.id, anchorId: row.anchorId, assignment: row.assignment })),
  }, null, 2));
  writeFileSync(resolve(outDir, 'coverage.json'), JSON.stringify(report, null, 2));
  writeFileSync(resolve(outDir, 'coverage.md'), renderReport(report));
}

function main(): void {
  const args = process.argv.slice(2);
  let seed = DEFAULT_SEED;
  let id: string | undefined;
  let outDir = DEFAULT_OUT;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--seed') seed = Number(args[++index]);
    else if (arg === '--id') id = args[++index];
    else if (arg === '--out') outDir = resolve(args[++index] ?? outDir);
    else if (arg && !arg.startsWith('--') && !id) id = arg;
  }
  const bank = generateBank(seed);
  if (id) {
    const base = baseCases.find((row) => row.id === id);
    if (base) {
      process.stdout.write(`${JSON.stringify({ layer: 'base', case: base, rule: decideGuided(ruleInputFromCase(base)) }, null, 2)}\n`);
      return;
    }
    const variant = bank.variants.find((row) => row.id === id);
    if (!variant) {
      process.stderr.write(`No está en el banco con la semilla ${seed}: ${id}\n`);
      process.exitCode = 1;
      return;
    }
    const anchor = baseCases.find((row) => row.id === variant.anchorId);
    process.stdout.write(`${JSON.stringify({ layer: 'variant', variant, anchorRule: anchor?.guided.ruleId }, null, 2)}\n`);
    return;
  }
  writeOutputs(outDir, bank.variants, bank.report);
  process.stdout.write(`${renderReport(bank.report)}\n`);
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (invoked) main();
