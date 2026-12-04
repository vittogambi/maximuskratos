import { mulberry32 } from './prng';

export type Dimension = { name: string; values: readonly string[]; relevant: boolean };

export type Assignment = Record<string, string>;

function pairKey(nameA: string, valueA: string, nameB: string, valueB: string): string {
  return nameA < nameB ? `${nameA}=${valueA}|${nameB}=${valueB}` : `${nameB}=${valueB}|${nameA}=${valueA}`;
}

/**
 * Cubrimiento de pares, voraz y determinista.
 * El desempate usa la semilla. No genera el producto cartesiano.
 */
export function coverPairs(dimensions: Dimension[], seed: number): { rows: Assignment[]; pairCount: number } {
  const uncovered = new Set<string>();
  for (let i = 0; i < dimensions.length; i += 1) {
    for (let j = i + 1; j < dimensions.length; j += 1) {
      for (const left of dimensions[i].values) {
        for (const right of dimensions[j].values) {
          uncovered.add(pairKey(dimensions[i].name, left, dimensions[j].name, right));
        }
      }
    }
  }
  const pairCount = uncovered.size;
  const rng = mulberry32(seed);
  const rows: Assignment[] = [];
  while (uncovered.size > 0) {
    const seedKey = [...uncovered].sort()[0]!;
    const [left, right] = seedKey.split('|');
    const [leftName, leftValue] = left.split('=');
    const [rightName, rightValue] = right.split('=');
    const row: Assignment = { [leftName]: leftValue, [rightName]: rightValue };
    for (const dimension of dimensions) {
      if (row[dimension.name]) continue;
      let bestScore = -1;
      let best: string[] = [];
      for (const value of dimension.values) {
        let score = 0;
        for (const [name, chosen] of Object.entries(row)) {
          if (uncovered.has(pairKey(name, chosen, dimension.name, value))) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          best = [value];
        } else if (score === bestScore) {
          best.push(value);
        }
      }
      best.sort();
      const index = best.length <= 1 ? 0 : Math.floor(rng() * best.length);
      row[dimension.name] = best[index] ?? best[0]!;
    }
    let fresh = 0;
    for (let i = 0; i < dimensions.length; i += 1) {
      for (let j = i + 1; j < dimensions.length; j += 1) {
        const key = pairKey(dimensions[i].name, row[dimensions[i].name]!, dimensions[j].name, row[dimensions[j].name]!);
        if (uncovered.delete(key)) fresh += 1;
      }
    }
    if (fresh === 0) throw new Error('El cubrimiento de pares no avanzó.');
    rows.push(row);
  }
  return { rows, pairCount };
}
