import { describe, expect, it } from 'vitest';
import {
  applyWelcomePatch,
  assertDisposableDatabase,
  databaseNameFromUrl,
  initialWelcomeState,
  loadWelcome,
  needsIntroduction,
  WELCOME_VERSION,
  type WelcomePatch,
  type WelcomeState,
} from '../src/auth/welcome-state';

const NOW = '2026-12-03T18:00:00.000Z';
const LATER = '2026-12-03T18:05:00.000Z';

function current(partial: Partial<WelcomeState> = {}): WelcomeState {
  return {
    version: WELCOME_VERSION,
    status: 'unseen',
    scene: 1,
    intent: null,
    updatedAt: NOW,
    ...partial,
  };
}

function patch(partial: Partial<WelcomePatch> = {}): WelcomePatch {
  return {
    version: WELCOME_VERSION,
    status: 'in_progress',
    scene: 2,
    intent: null,
    baseUpdatedAt: NOW,
    confirmIntent: false,
    ...partial,
  };
}

describe('bienvenida@1', () => {
  it('solo obliga la introducción en unseen o in_progress de esta versión', () => {
    expect(needsIntroduction(null)).toBe(false);
    expect(needsIntroduction(initialWelcomeState(NOW))).toBe(true);
    expect(needsIntroduction(current({ status: 'in_progress', scene: 3 }))).toBe(true);
    expect(needsIntroduction(current({ status: 'skipped' }))).toBe(false);
    expect(needsIntroduction(current({ status: 'completed', intent: 'organize' }))).toBe(false);
    expect(needsIntroduction({ ...current(), version: 'bienvenida@2' })).toBe(false);
  });

  it('una petición in_progress no revierte completed ni skipped', () => {
    const completed = applyWelcomePatch(
      { kind: 'current', state: current({ status: 'completed', intent: 'change', scene: 4 }) },
      patch({ status: 'in_progress', scene: 2 }),
      LATER,
    );
    expect(completed).toEqual({ ok: false, code: 'forbidden' });
    const skipped = applyWelcomePatch(
      { kind: 'current', state: current({ status: 'skipped' }) },
      patch(),
      LATER,
    );
    expect(skipped).toEqual({ ok: false, code: 'forbidden' });
  });

  it('rechaza una base atrasada', () => {
    const result = applyWelcomePatch(
      { kind: 'current', state: current() },
      patch({ baseUpdatedAt: '2026-12-01T00:00:00.000Z' }),
      LATER,
    );
    expect(result).toEqual({ ok: false, code: 'stale' });
  });

  it('el repaso no cambia la preferencia sin confirmación', () => {
    const stored = current({ status: 'completed', intent: 'organize', scene: 4 });
    const denied = applyWelcomePatch(
      { kind: 'current', state: stored },
      patch({ status: 'completed', scene: 4, intent: 'know', confirmIntent: false }),
      LATER,
    );
    expect(denied).toEqual({ ok: false, code: 'forbidden' });
    const allowed = applyWelcomePatch(
      { kind: 'current', state: stored },
      patch({ status: 'completed', scene: 4, intent: 'know', confirmIntent: true }),
      LATER,
    );
    expect(allowed.ok).toBe(true);
    if (allowed.ok) expect(allowed.state.intent).toBe('know');
  });

  it('omitir desde unseen cierra la introducción sin completarla', () => {
    const result = applyWelcomePatch(
      { kind: 'current', state: current() },
      patch({ status: 'skipped', scene: 1 }),
      LATER,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.status).toBe('skipped');
      expect(result.state.intent).toBeNull();
      expect(needsIntroduction(result.state)).toBe(false);
    }
  });

  it('omitir desde in_progress no inventa una intención', () => {
    const result = applyWelcomePatch(
      { kind: 'current', state: current({ status: 'in_progress', scene: 2 }) },
      patch({ status: 'skipped', scene: 2, intent: 'change' }),
      LATER,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.status).toBe('skipped');
      expect(result.state.intent).toBeNull();
    }
  });

  it('una versión futura no se degrada', () => {
    const result = applyWelcomePatch({ kind: 'foreign', version: 'bienvenida@9' }, patch({ confirmIntent: true, status: 'completed' }), LATER);
    expect(result).toEqual({ ok: false, code: 'forbidden' });
    expect(loadWelcome({ version: 'bienvenida@9', status: 'unseen' }).kind).toBe('foreign');
  });

  it('una cuenta anterior no entra en in_progress', () => {
    const result = applyWelcomePatch({ kind: 'empty' }, patch({ baseUpdatedAt: null }), LATER);
    expect(result).toEqual({ ok: false, code: 'forbidden' });
  });

  it('reconoce la base por el nombre, no por el texto completo', () => {
    expect(databaseNameFromUrl('postgresql://mk:secret@127.0.0.1:5433/mk_m12')).toBe('mk_m12');
    expect(databaseNameFromUrl('postgresql://mk:secret@127.0.0.1:5433/maximuskratos')).toBe('maximuskratos');
    expect(() => assertDisposableDatabase('postgresql://mk:secret@127.0.0.1:5433/maximuskratos')).toThrow(/mk_m12/);
    expect(() => assertDisposableDatabase('postgresql://mk:secret@127.0.0.1:5433/mk_m12')).not.toThrow();
  });
});
