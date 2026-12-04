const READING_PREFIX = 'Parte de una lectura que reconociste: ';

/** Reasons that appear on more than one suggestion. */
export function repeatedReasons(items: { reasons: string[] }[]): string[] {
  if (items.length < 2) return [];
  const counts = new Map<string, number>();
  const order: string[] = [];
  for (const item of items) {
    for (const reason of new Set(item.reasons)) {
      if (!counts.has(reason)) order.push(reason);
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
  }
  return order.filter((reason) => (counts.get(reason) ?? 0) > 1);
}

export function reasonsExcept(reasons: string[], skip: readonly string[]): string[] {
  const hidden = new Set(skip);
  return reasons.filter((reason) => !hidden.has(reason));
}

function readingCore(interpretation: string): string {
  const withoutHedge = interpretation.trim().replace(/\.$/, '').replace(/^Puede que /i, '');
  const core = withoutHedge.split(/ te cueste| más de lo que/i)[0].replace(/^haya /i, '').trim();
  return core.charAt(0).toUpperCase() + core.slice(1);
}

function readingGlance(interpretation: string): string {
  const body = readingCore(interpretation);
  return `Relacionada con ${body.charAt(0).toLowerCase()}${body.slice(1)}.`;
}

export type ReasonFacts = { readings: string[]; changes: string[]; other: string[] };

/** Short facts for the detail sheet. The engine sentences are not shown as paragraphs. */
export function reasonFacts(reasons: string[]): ReasonFacts {
  const readings: string[] = [];
  const changes: string[] = [];
  const other: string[] = [];
  for (const reason of reasons) {
    if (reason.startsWith(READING_PREFIX)) {
      readings.push(readingCore(reason.slice(READING_PREFIX.length)));
    } else if (reason.startsWith('Coincide con «')) {
      const label = reason.match(/«([^»]+)»/)?.[1];
      if (label) changes.push(label);
    } else if (reason.trim()) {
      other.push(reason.trim());
    }
  }
  return { readings, changes, other };
}

/** One short line for a card. The original sentences stay in the details. */
export function strategyWhy(reasons: string[]): string | null {
  const reading = reasons.find((reason) => reason.startsWith(READING_PREFIX));
  if (reading) return readingGlance(reading.slice(READING_PREFIX.length));
  const goal = reasons.find((reason) => reason.startsWith('Coincide con «'));
  if (goal) {
    const label = goal.match(/«([^»]+)»/)?.[1];
    return label ? `Coincide con «${label}».` : goal;
  }
  return reasons.find((reason) => reason.trim()) ?? null;
}

/** One paragraph for motives shared by more than one suggestion. */
export function sharedGlance(items: { reasons: string[] }[]): string | null {
  const lines = repeatedReasons(items).map((reason) => strategyWhy([reason])).filter((line): line is string => Boolean(line));
  return lines.length ? lines.join(' ') : null;
}
