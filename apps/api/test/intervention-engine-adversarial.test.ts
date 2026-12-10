import { describe, expect, it } from 'vitest';
import { readSources, reviewProposal, type Pack } from '../src/journey/intervention/engine';
import type { LedgerEntry } from '../src/instrumentos/answer-ledger';

const TEST_PACK: Pack = {
  territory: 'MENTALIDAD',
  scales: {
    s1: { instrument: 'E-AUD-001', row: 1, question: 'Escala 1' },
  },
  difficulties: {},
  choices: {},
  readings: [],
  templates: [],
};

function ledgerEntry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    sourceRef: 'formulario-v1:E-AUD-001!R1',
    instrument: 'E-AUD-001',
    row: 1,
    value: '4',
    exceptionKind: null,
    catalogVersion: '2026.1',
    revision: 1,
    ...overrides,
  } as LedgerEntry;
}

describe('Intervention engine adversarial regressions (M11.1)', () => {
  it('rejects partially parseable scale values like "3abc" and "3.5"', () => {
    const res1 = readSources(TEST_PACK, [ledgerEntry({ value: '3abc' })]);
    expect(res1.scales.s1).toBeUndefined();
    expect(res1.ineligible[0]?.reason).toBe('NO_VALUE');

    const res2 = readSources(TEST_PACK, [ledgerEntry({ value: '3.5' })]);
    expect(res2.scales.s1).toBeUndefined();
    expect(res2.ineligible[0]?.reason).toBe('NO_VALUE');

    const res3 = readSources(TEST_PACK, [ledgerEntry({ value: ' 4 ' })]);
    expect(res3.scales.s1?.value).toBe(4);
  });

  it('picks the highest ledger revision regardless of input array order', () => {
    const res = readSources(TEST_PACK, [
      ledgerEntry({ value: '5', revision: 3 }),
      ledgerEntry({ value: '1', revision: 1 }),
      ledgerEntry({ value: '2', revision: 2 }),
    ]);
    expect(res.scales.s1?.value).toBe(5);
    expect(res.scales.s1?.source.revision).toBe(3);
  });

  it('distinguishes UNKNOWN, MAINTAINED, and NOT_APPLICABLE in reviewProposal', () => {
    const unknown = reviewProposal({ execution: 'SUFFICIENT', progress: 'UNKNOWN' });
    expect(unknown.code).toBe('CHECK');
    expect(unknown.text).toContain('no hay información suficiente');
    expect(unknown.text).not.toContain('todavía no se ve avance');

    const maintained = reviewProposal({ execution: 'SUFFICIENT', progress: 'MAINTAINED' });
    expect(maintained.code).toBe('KEEP');
    expect(maintained.text).toContain('se mantuvo estable');

    const na = reviewProposal({ execution: 'NOT_APPLICABLE', progress: 'UNKNOWN' });
    expect(na.code).toBe('CHECK');
    expect(na.text).toContain('No hubo veces en las que esto aplicara');
  });
});
