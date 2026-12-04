import { calendarById } from './calendar-oracle';
import { cases01 } from './cases-01';
import { cases02 } from './cases-02';
import { cases03 } from './cases-03';
import { validateCase, type BankCase } from './schema';

export function loadBaseCases(): BankCase[] {
  const rows = [...cases01, ...cases02, ...cases03];
  const ids = new Set<string>();
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error(`id repetido: ${row.id}`);
    ids.add(row.id);
    const errors = validateCase(row);
    if (errors.length) throw new Error(`${row.id}: ${errors.join(' | ')}`);
    const clock = calendarById(row.context.clock.id);
    if (clock.today !== row.context.clock.today || clock.reviewedWeek !== row.context.clock.reviewedWeek) {
      throw new Error(`${row.id}: el reloj no coincide con el oráculo escrito`);
    }
    if (row.guided.decision === 'PROPOSE' && row.guided.appliesFrom !== clock.appliesFrom) {
      throw new Error(`${row.id}: fecha ${row.guided.appliesFrom} distinta del oráculo ${clock.appliesFrom}`);
    }
  }
  return rows;
}

export const baseCases = loadBaseCases();
