/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StepResult } from '@/components/member/design/StepResult';
import { StepReview } from '@/components/member/design/StepReview';
import { StepStrategy } from '@/components/member/design/StepStrategy';
import type { DesignContext, DesignView } from '@/lib/intervention-api';

const patchDesignMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/intervention-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/intervention-api')>('@/lib/intervention-api');
  return {
    ...actual,
    patchDesign: patchDesignMock,
  };
});

vi.mock('@/components/app-shell/LeaveGuard', () => ({
  useLeaveGuard: () => {},
}));

const baseContext = (): DesignContext => ({
  territory: 'MENTALIDAD',
  version: '1',
  goals: [{ id: 'focus', label: 'Enfoque' }],
  readings: [],
  setAside: 0,
  hasAnswers: false,
  modifiers: { suggestMinimum: null, environmentAlternative: null },
  direction: null,
  priorPlans: [],
  otherActiveMinutes: 0,
  marks: [],
  patterns: [{ id: 'HABIT', label: 'Repetir', description: 'Cada semana' }],
  catalog: [
    {
      id: 'tmpl-block',
      version: '1',
      group: 'mentalidad',
      goal: 'focus',
      title: 'Proteger un bloque',
      seeks: 'Enfoque',
      action: 'Reserva tiempo',
      schedule: { kind: 'WEEKLY', occasionsPerWeek: 2, minutesPerOccasion: 30 },
      minimum: { text: 'Mínimo', occasionsPerWeek: 1, minutesPerOccasion: 15, indicators: [] },
      doneWhen: 'Bloque reservado',
      indicators: [],
      horizonWeeks: 4,
      focusPrompt: '¿Qué proteges?',
      stagePrompt: '¿Cómo reconoces la etapa?',
      notes: [],
    },
  ],
});

const baseDesign = (overrides: Partial<DesignView> = {}): DesignView => ({
  planId: 'plan-a',
  territory: 'MENTALIDAD',
  stage: 'PREPARING',
  version: 1,
  adopted: false,
  minimum: false,
  change: { text: 'Ordenar la semana', why: 'Para no improvisar', goal: null, contextReadingIds: [], purposeRevisionId: null, linkKind: null },
  directionAtDraft: null,
  result: { saved: true, mode: 'RESULT', soughtOutcome: 'Viernes tranquilo', criterion: 'Dos cosas hechas', evidenceHint: null, horizonWeeks: 4 },
  strategy: null,
  template: null,
  actions: [{ key: 'a1', title: 'Bloque', doneWhen: 'Hecho', cue: null, minimum: null, schedule: { kind: 'WEEKLY', occasionsPerWeek: 2, minutesPerOccasion: 30 }, contentTags: [], source: { kind: 'TEMPLATE', templateId: 'tmpl-block', usesMinimum: false }, basis: 1 }],
  obstacles: [],
  resources: null,
  protectNote: 'Por ahora no hay nada que cuidar.',
  loadConfirmed: true,
  environmentAccepted: false,
  load: { byWeek: [60, 60, 60, 60], maxWeekly: 60, occasionsFirstWeek: 2, demanding: false },
  stale: false,
  readiness: { ready: true, missing: [] },
  resumeStep: 3,
  recommendations: {
    basis: 'NONE',
    note: 'Todavía no hay datos tuyos que apunten a una estrategia en particular.',
    items: [],
  },
  safety: { health: false, conversation: false, restricted: [] },
  context: baseContext(),
  ...overrides,
});

beforeEach(() => {
  patchDesignMock.mockReset();
});

afterEach(() => cleanup());

describe('P09b pasos 2 y 3', () => {
  it('muestra el cambio en superficie y el motivo solo en detalles', async () => {
    const user = userEvent.setup();
    render(<StepResult design={baseDesign()} onSaved={vi.fn()} />);
    expect(screen.getByText('Ordenar la semana')).toBeTruthy();
    expect(screen.getByText('¿Qué quieres que sea distinto?')).toBeTruthy();
    const card = document.querySelector('.mk-dp-result__change-card');
    expect(card?.textContent).not.toContain('Para no improvisar');
    await user.click(screen.getByText('Detalles adicionales'));
    expect(screen.getByText('Para no improvisar')).toBeTruthy();
    expect(screen.queryByLabelText('¿Por qué te importa?')).toBeNull();
  });

  it('oculta el catálogo hasta «Ver más estrategias»', async () => {
    const user = userEvent.setup();
    render(<StepStrategy design={baseDesign({ resumeStep: 3 })} onSaved={vi.fn()} />);
    expect(screen.queryByText('Proteger un bloque')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Explorar ideas' }));
    expect(screen.getByText('Proteger un bloque')).toBeTruthy();
  });
});

describe('P09c pasos 4 y 5', () => {
  it('normaliza el cuidado legado al texto canónico en revisión', () => {
    render(<StepReview design={baseDesign({ resumeStep: 5 })} onGo={vi.fn()} onReload={vi.fn()} />);
    expect(screen.getByText(/Cuida lo que importa: No has identificado aspectos que requieran atención especial/)).toBeTruthy();
    expect(screen.getByText(/Confirmaste que puedes dedicar ese tiempo/)).toBeTruthy();
    expect(screen.getByText('Dos cosas hechas')).toBeTruthy();
  });
});
