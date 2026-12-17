/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StepChange } from '@/components/member/design/StepChange';
import type { DesignContext, DesignView, Reading } from '@/lib/intervention-api';
// DesignView is used in renderStep.
import { writeDesignResume, readDesignResume, clearDesignResume, preparingPlanHref } from '@/lib/design-resume';

const pushMock = vi.hoisted(() => vi.fn());
const createDesignMock = vi.hoisted(() => vi.fn());
const patchDesignMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/direction-explore-handoff', () => ({
  resolveDirectionExploreHandoff: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/components/app-shell/LeaveGuard', () => ({
  useLeaveGuard: () => {},
}));

vi.mock('@/lib/intervention-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/intervention-api')>('@/lib/intervention-api');
  return {
    ...actual,
    createDesign: createDesignMock,
    patchDesign: patchDesignMock,
  };
});

const reading = (overrides: Partial<Reading> = {}): Reading => ({
  id: 'r1',
  group: 'relaciones',
  goal: 'pareja',
  status: 'CANDIDATE',
  declared: ['A «¿Cómo está tu pareja?» respondiste «Tensa».'],
  interpretation: 'Puede que la relación de pareja esté pidiendo más presencia.',
  question: '¿Te representa?',
  asksFocus: null,
  vision: null,
  sources: [],
  signature: 'sig',
  recognition: null,
  plans: [],
  ...overrides,
});

const baseContext = (overrides: Partial<DesignContext> = {}): DesignContext => ({
  territory: 'RELACIONES',
  version: '1',
  goals: [
    { id: 'pareja', label: 'Cuidar la relación de pareja' },
    { id: 'familia', label: 'Ordenar un vínculo familiar' },
  ],
  readings: [],
  setAside: 0,
  hasAnswers: false,
  modifiers: { suggestMinimum: null, environmentAlternative: null },
  direction: null,
  priorPlans: [],
  otherActiveMinutes: 0,
  marks: [],
  patterns: [],
  catalog: [],
  ...overrides,
});

function renderStep(context: DesignContext = baseContext(), design: DesignView | null = null) {
  const onSaved = vi.fn();
  render(
    <div data-mk-surface="member">
      <StepChange territory={context.territory} context={context} design={design} onSaved={onSaved} />
    </div>,
  );
  return { onSaved };
}

beforeEach(() => {
  pushMock.mockReset();
  createDesignMock.mockReset();
  patchDesignMock.mockReset();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe('Paso 1 de Diseñar', () => {
  it('pone la pregunta en primer plano y oculta el vínculo permanente a Descubrir', () => {
    renderStep();
    expect(screen.getByRole('heading', { name: '¿Qué quieres cambiar?' })).toBeTruthy();
    expect(screen.getByText('Describe una situación concreta que quieras cambiar.')).toBeTruthy();
    expect(screen.getByLabelText('El cambio que buscas')).toBeTruthy();
    expect(document.querySelector('label[for="design-change"]')?.className ?? '').not.toContain('mk-mx-sr-only');
    expect(screen.queryByText(/Tipo de cambio/)).toBeNull();
    expect(screen.queryByText(/Ver preguntas/)).toBeNull();
    expect(screen.queryByText('Guardar y responder')).toBeNull();
    expect(screen.queryByText('Ver ejemplos')).toBeNull();
    expect(screen.getByRole('button', { name: 'Necesito inspiración' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Por qué es importante para mí/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Explorar mis relaciones' })).toBeTruthy();
  });

  it('no interrumpe con explorar cuando el cambio ya está escrito', async () => {
    const user = userEvent.setup();
    renderStep();
    await user.type(screen.getByLabelText('El cambio que buscas'), 'Quiero conversar sin distracciones');
    expect(screen.queryByText('¿Todavía no tienes claro qué cambiar?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Explorar mis relaciones' })).toBeNull();
  });

  it('ofrece consultar respuestas cuando ya hay contenido, sin exigir reconocimiento', () => {
    renderStep(baseContext({
      hasAnswers: true,
      readings: [reading()],
    }));
    expect(screen.queryByRole('button', { name: 'Explorar mis relaciones' })).toBeNull();
    expect(screen.getByText('Consultar lo que ya respondí')).toBeTruthy();
    expect(screen.queryByText('¿Te representa?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Me representa' })).toBeNull();
  });

  it('permite usar una lectura reconocida como inspiración sin sustituir el texto', async () => {
    const user = userEvent.setup();
    renderStep(baseContext({
      hasAnswers: true,
      readings: [reading({ recognition: 'REPRESENTS' })],
    }));
    await user.click(screen.getByText('Usar una lectura como inspiración'));
    expect(screen.getByText(/la relación de pareja esté pidiendo más presencia/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Usar como punto de partida' }));
    expect((screen.getByLabelText('El cambio que buscas') as HTMLTextAreaElement).value).toContain('relación de pareja');
  });

  it('no sustituye el texto escrito al elegir un ejemplo', async () => {
    const user = userEvent.setup();
    renderStep();
    const field = screen.getByLabelText('El cambio que buscas');
    await user.type(field, 'Quiero una cena sin pantallas');
    await user.click(screen.getByRole('button', { name: 'Necesito inspiración' }));
    await user.click(screen.getByRole('button', { name: /Ver ejemplo: Quiero reservar un momento/ }));
    expect((field as HTMLTextAreaElement).value).toBe('Quiero una cena sin pantallas');
    expect(screen.queryByText(/No sustituye lo que ya escribiste/)).toBeNull();
  });

  it('no ofrece como sugerencia el texto que ya está escrito', async () => {
    const user = userEvent.setup();
    renderStep();
    const phrase = 'Quiero reservar un momento cada semana para conversar con mi pareja sin distracciones.';
    await user.click(screen.getByRole('button', { name: 'Necesito inspiración' }));
    expect(screen.getByRole('button', { name: new RegExp(phrase.slice(0, 24)) })).toBeTruthy();
    await user.clear(screen.getByLabelText('El cambio que buscas'));
    await user.type(screen.getByLabelText('El cambio que buscas'), phrase);
    expect(screen.queryByRole('button', { name: new RegExp(phrase.slice(0, 24)) })).toBeNull();
  });

  it('explica el retorno y usa Guardar y explorar', async () => {
    const user = userEvent.setup();
    renderStep();
    await user.click(screen.getByRole('button', { name: 'Explorar mis relaciones' }));
    const sheet = await screen.findByRole('dialog', { name: 'Puedes guardar y volver' });
    expect(within(sheet).getByText(/Conservamos el ámbito/)).toBeTruthy();
    expect(within(sheet).queryByText('Guardar y responder')).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Guardar y explorar' }));
    expect(createDesignMock).not.toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith('/ambito/RELACIONES?fase=descubre');
    expect(readDesignResume()).toMatchObject({ planId: null, territory: 'RELACIONES', paso: 1 });
  });
});

describe('retorno al plan', () => {
  it('apunta el CTA de un borrador al paso conservado, sin crear otro plan', () => {
    writeDesignResume({
      planId: 'plan-rel',
      territory: 'RELACIONES',
      paso: 1,
      goal: 'pareja',
      change: 'Conversar sin teléfono',
      why: '',
    });
    expect(preparingPlanHref('plan-rel', 'RELACIONES')).toBe('/disenar/plan-rel?territorio=RELACIONES&paso=1');
    expect(preparingPlanHref('otro', 'RELACIONES')).toBe('/disenar/otro?territorio=RELACIONES');
    clearDesignResume();
    expect(preparingPlanHref('plan-rel', 'RELACIONES')).toBe('/disenar/plan-rel?territorio=RELACIONES');
  });

  it('no copia el texto personal si el borrador ya tiene plan, y lo descarta si la cuenta no coincide', () => {
    writeDesignResume({
      accountId: 'cuenta-a',
      planId: 'plan-rel',
      territory: 'RELACIONES',
      paso: 1,
      goal: 'pareja',
      change: 'Conversar sin teléfono',
      why: 'Porque importa',
    });
    const stored = JSON.parse(sessionStorage.getItem('mk-design-resume') ?? '{}') as { change?: string; why?: string };
    expect(stored.change).toBe('');
    expect(stored.why).toBe('');
    expect(readDesignResume('cuenta-b')).toBeNull();
    expect(sessionStorage.getItem('mk-design-resume')).toBeNull();
  });
});
