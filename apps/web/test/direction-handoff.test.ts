/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearDirectionExploreHandoff,
  handoffFromExplorationDraft,
  readDirectionExploreHandoff,
  resolveDirectionExploreHandoff,
  writeDirectionExploreHandoff,
  type DirectionExploreHandoff,
} from '@/lib/direction-explore-handoff';
import type { DirectionExplorationDraft } from '@/lib/journey-api';

const fetchExplorationMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchDirectionExploration: fetchExplorationMock,
  };
});

const baseDraft = (): DirectionExplorationDraft => ({
  version: 1,
  updatedAt: new Date().toISOString(),
  step: 'done',
  questionAccepted: '¿Puedo enseñar sin agotarme?',
  trialAccepted: 'Probar una sesión corta con un amigo',
  observeAccepted: 'Si me siento con ganas de repetir',
});

describe('direction explore handoff', () => {
  beforeEach(() => {
    sessionStorage.clear();
    fetchExplorationMock.mockReset();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('builds handoff from exploration draft', () => {
    const handoff = handoffFromExplorationDraft(baseDraft());
    expect(handoff?.trialWhat).toContain('sesión');
    expect(handoff?.trialDiscover).toContain('enseñar');
  });

  it('prefers session storage over server draft', async () => {
    const local: DirectionExploreHandoff = {
      statement: '',
      trialWhat: 'Desde sesión',
      trialDiscover: 'Pregunta local',
    };
    writeDirectionExploreHandoff(local);
    fetchExplorationMock.mockResolvedValue({ draft: baseDraft() });
    const resolved = await resolveDirectionExploreHandoff('token');
    expect(resolved?.trialWhat).toBe('Desde sesión');
    expect(fetchExplorationMock).not.toHaveBeenCalled();
  });

  it('falls back to server when session is empty', async () => {
    fetchExplorationMock.mockResolvedValue({ draft: baseDraft() });
    const resolved = await resolveDirectionExploreHandoff('token');
    expect(fetchExplorationMock).toHaveBeenCalledWith('token');
    expect(resolved?.trialWhat).toContain('sesión');
  });

  it('clear removes session handoff', () => {
    writeDirectionExploreHandoff({ statement: '', trialWhat: 'X' });
    expect(readDirectionExploreHandoff()?.trialWhat).toBe('X');
    clearDirectionExploreHandoff();
    expect(readDirectionExploreHandoff()).toBeNull();
  });
});
