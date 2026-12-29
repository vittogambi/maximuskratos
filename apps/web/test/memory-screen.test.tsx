/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryScreen } from '@/features/memory/MemoryScreen';
import { buildMemoryTimeline } from '@/features/memory/memory-events';
import type { MemberIntelligenceView, MemoryView } from '@/lib/journey-api';

const fetchMemoryMock = vi.hoisted(() => vi.fn());
const searchParamsRef = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => searchParamsRef.current,
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({ user: { id: 'u1' }, loading: false }),
}));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchMemory: fetchMemoryMock,
    journeyWeeks: vi.fn().mockResolvedValue([]),
    fetchMemberIntelligence: vi.fn().mockResolvedValue(null),
  };
});

vi.mock('@/lib/life/life-records-api', () => ({
  fetchDailyReflections: vi.fn().mockResolvedValue([]),
  fetchLifeWeekReviews: vi.fn().mockResolvedValue([]),
  fetchRoutineSnapshots: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/life/life-client', () => ({
  getLife: vi.fn().mockResolvedValue({ status: 404, body: {}, unknown: false }),
}));

vi.mock('@/lib/ikigai-api', () => ({
  ikigaiApi: { listMine: vi.fn().mockResolvedValue({ sessions: [] }) },
}));

const sample = (): MemoryView => ({
  signedContract: null,
  draftPurpose: null,
  directionHistory: [
    {
      id: 'rev-1',
      revision: 2,
      statement: 'Cuidar mi energía',
      desiredChange: null,
      createdAt: '2026-01-15T12:00:00.000Z',
      mode: 'CLEAR',
    },
  ],
  plans: [
    {
      id: 'plan-a',
      title: 'Plan activo',
      outcome: 'X',
      whyItMatters: null,
      stage: 'ACTIVE',
      closedReason: null,
      achievedAt: null,
      learningNote: null,
      directionStatement: null,
    },
    {
      id: 'plan-b',
      title: 'Plan cerrado',
      outcome: 'Dormir mejor',
      whyItMatters: 'Para rendir en el día',
      stage: 'CLOSED',
      closedReason: 'ACHIEVED',
      achievedAt: '2026-02-01T12:00:00.000Z',
      learningNote: 'Necesito cerrar pantallas antes',
      directionStatement: 'Cuidar mi energía',
    },
  ],
});

describe('MemoryScreen', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  });

  afterEach(() => {
    cleanup();
    fetchMemoryMock.mockReset();
    searchParamsRef.current = new URLSearchParams();
  });

  it('renders direction history without revision prefix', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    expect(await screen.findByText(/Cuidar mi energía/)).toBeTruthy();
    expect(screen.queryByText(/v2:/)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Mi historia' })).toBeTruthy();
  });

  it('lists closed plans in the journal and open plans apart', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    expect(await screen.findByText('Plan cerrado')).toBeTruthy();
    expect(screen.getByText('Plan cerrado con logro')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Cambios en marcha' })).toBeTruthy();
    expect(screen.getByText('Plan activo')).toBeTruthy();
  });

  it('shows one empty panel when there is no saved evidence', async () => {
    fetchMemoryMock.mockResolvedValue({
      signedContract: null,
      draftPurpose: null,
      directionHistory: [],
      plans: [],
    });
    render(<MemoryScreen />);
    expect(await screen.findByRole('heading', { name: 'Aún no tienes aprendizajes guardados' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Crear un plan' }).getAttribute('href')).toBe('/disenar');
    expect(screen.queryByRole('heading', { name: 'Tu dirección en el tiempo' })).toBeNull();
    expect(screen.queryByText(/Todavía no guardaste una dirección/)).toBeNull();
  });

  it('sends an active plan without learnings to that week', async () => {
    fetchMemoryMock.mockResolvedValue({
      signedContract: null,
      draftPurpose: null,
      directionHistory: [],
      plans: [
        {
          id: 'plan-live',
          title: 'Una promesa pequeña',
          outcome: 'Cumplirla',
          whyItMatters: null,
          stage: 'ACTIVE',
          closedReason: null,
          achievedAt: null,
          learningNote: null,
          directionStatement: null,
        },
      ],
    });
    render(<MemoryScreen />);
    const link = await screen.findByRole('link', { name: 'Ir a mi semana' });
    expect(link.getAttribute('href')).toBe('/semana?planId=plan-live');
    expect(screen.getAllByText(/Una promesa pequeña/).length).toBeGreaterThan(0);
  });

  it('shows the closed-plan learning note in the journal', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    expect(await screen.findByText('Necesito cerrar pantallas antes')).toBeTruthy();
  });

  it('includes territoryCuts and closed plans without achievedAt in timeline', () => {
    const events = buildMemoryTimeline({
      memory: {
        signedContract: null,
        draftPurpose: null,
        directionHistory: [],
        plans: [
          {
            id: 'plan-closed-no-ach',
            title: 'Enfoque descartado',
            outcome: 'Probar horario',
            whyItMatters: null,
            stage: 'CLOSED',
            closedReason: 'CHANGED_APPROACH',
            achievedAt: null,
            closedAt: '2026-12-10T15:00:00.000Z',
            learningNote: 'Mejor en la mañana',
            directionStatement: null,
          },
        ],
      },
      intelligence: {
        territoryCuts: [
          {
            id: 'cut-1',
            territory: 'MENTALIDAD',
            createdAt: '2026-12-12T10:00:00.000Z',
            general: null,
            changes: [
              { sourceRef: 'r1', from: '2', to: '4' },
              { sourceRef: 'r2', from: '1', to: '3' },
            ],
          },
        ],
      } as unknown as MemberIntelligenceView,
      reflections: [],
      weekReviews: [],
      routineSnapshots: [],
    });
    expect(events.some((e) => e.kind === 'TERRITORY_CUT' && e.title === 'Actualizaste Mentalidad')).toBe(true);
    expect(events.some((e) => e.kind === 'PLAN_CLOSED' && e.badge === 'Plan cerrado' && e.title === 'Enfoque descartado')).toBe(true);
  });

  it('offers Comparar versiones only when at least two routine snapshots exist', () => {
    const emptyMem: MemoryView = { signedContract: null, draftPurpose: null, directionHistory: [], plans: [] };
    const one = buildMemoryTimeline({
      memory: emptyMem,
      intelligence: null,
      reflections: [],
      weekReviews: [],
      routineSnapshots: [
        { id: 's1', source: 'FOUNDATION_CONFIRMED', capturedAt: '2026-12-01T12:00:00.000Z', activityCount: 3, describedMinutes: 600 },
      ] as unknown as import('@/lib/life/life-records-api').RoutineSnapshotDto[],
    });
    expect(one[0]?.hrefLabel).toBe('Ver rutina actual');

    const two = buildMemoryTimeline({
      memory: emptyMem,
      intelligence: null,
      reflections: [],
      weekReviews: [],
      routineSnapshots: [
        { id: 's1', source: 'FOUNDATION_CONFIRMED', capturedAt: '2026-12-01T12:00:00.000Z', activityCount: 3, describedMinutes: 600 },
        { id: 's2', source: 'ROUTINE_UPDATED', capturedAt: '2026-12-10T12:00:00.000Z', activityCount: 4, describedMinutes: 700 },
      ] as unknown as import('@/lib/life/life-records-api').RoutineSnapshotDto[],
    });
    expect(two[0]?.hrefLabel).toBe('Comparar versiones');
  });
});
