/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const searchParamsMock = vi.hoisted(() => vi.fn(() => new URLSearchParams()));
const calendarMock = vi.hoisted(() => vi.fn());
const weeksMock = vi.hoisted(() => vi.fn());
const occasionSummaryMock = vi.hoisted(() => vi.fn());
const weekEntryMock = vi.hoisted(() => vi.fn());
const weekViewMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => searchParamsMock(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [k: string]: unknown }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('@/components/auth-session-provider', () => ({
  useAuthSession: () => ({ status: 'authenticated', user: { id: 'u-6b', email: 'u@fixtures.mk.invalid' } }),
}));

vi.mock('@/lib/auth-storage', () => ({ getAccessToken: () => 'token-6b' }));

vi.mock('@/lib/week-plan-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/week-plan-api')>('@/lib/week-plan-api');
  return {
    ...actual,
    fetchWeekPlanEntry: weekEntryMock,
    fetchWeekPlanWeek: weekViewMock,
  };
});

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    journeyCalendar: calendarMock,
    journeyWeeks: weeksMock,
    fetchOccasionSummary: occasionSummaryMock,
  };
});

import { CalendarScreen } from '@/components/journey/CalendarScreen';
import { ContinuityCard } from '@/components/widgets/ContinuityCard';
import { WeeklyHistoryWidget, summarizeClosedWeeks } from '@/components/widgets/WeeklyHistoryWidget';

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...listTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

describe('MK6-01: Revisión de organización en Semana sin plan activo', () => {
  beforeEach(() => {
    searchParamsMock.mockReturnValue(new URLSearchParams());
    weeksMock.mockResolvedValue([]);
    occasionSummaryMock.mockResolvedValue({
      weekStart: '2026-11-23',
      weekEnd: '2026-11-29',
      today: '2026-11-25',
      totalCounted: 0,
      done: 0,
      skipped: 0,
      notApplicable: 0,
      pending: 0,
      ahead: 0,
      unmarked: 0,
      hasOpenFlexible: false,
      plans: [],
    });
    weekViewMock.mockResolvedValue({
      today: '2026-11-25',
      timezone: 'America/Santiago',
      weekStart: '2026-11-23',
      organization: null,
      openDraft: null,
      previousWeekPayload: null,
      planningBaseline: null,
      catalog: { available: [], references: [] },
      registrableActionIds: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('muestra Revisar organización cuando primaryEntry es review_organization y no hay plan activo', async () => {
    calendarMock.mockResolvedValue({
      today: '2026-11-25',
      weekStart: '2026-11-23',
      weekEnd: '2026-11-29',
      plans: [],
      schedules: [],
      records: [],
    });
    weekEntryMock.mockResolvedValue({
      entry: {
        draftOpen: false,
        currentWeekOrganized: true,
        currentWeekStart: '2026-11-23',
        reviewDueWeekStarts: ['2026-11-23'],
        primaryEntry: 'review_organization',
      },
    });

    render(<CalendarScreen />);

    const reviewLink = await screen.findByRole('link', { name: /Revisar organización/i });
    expect(reviewLink.getAttribute('href')).toBe('/semana/organizacion?semana=2026-11-23');
    expect(screen.queryByText(/Tu semana está por tomar forma/i)).toBeNull();
    expect(screen.getByText(/organización semanal está lista para revisar/i)).toBeTruthy();
  });

  it('no niega una organización confirmada antes de la fecha de revisión cuando no hay plan activo', async () => {
    calendarMock.mockResolvedValue({
      today: '2026-11-24',
      weekStart: '2026-11-23',
      weekEnd: '2026-11-29',
      plans: [],
      schedules: [],
      records: [],
    });
    weekEntryMock.mockResolvedValue({
      entry: {
        draftOpen: false,
        currentWeekOrganized: true,
        currentWeekStart: '2026-11-23',
        reviewDueWeekStarts: [],
        primaryEntry: 'semana',
      },
    });

    render(<CalendarScreen />);

    await screen.findByText(/Esta semana ya tiene una organización confirmada/i);
    expect(screen.queryByRole('link', { name: /Revisar organización/i })).toBeNull();
    expect(screen.queryByText(/Tu semana está por tomar forma/i)).toBeNull();
  });

  it('conserva el estado vacío estándar cuando no hay plan activo ni organización confirmada', async () => {
    calendarMock.mockResolvedValue({
      today: '2026-11-25',
      weekStart: '2026-11-23',
      weekEnd: '2026-11-29',
      plans: [],
      schedules: [],
      records: [],
    });
    weekEntryMock.mockResolvedValue({
      entry: {
        draftOpen: false,
        currentWeekOrganized: false,
        currentWeekStart: '2026-11-23',
        reviewDueWeekStarts: [],
        primaryEntry: 'organize',
      },
    });

    render(<CalendarScreen />);

    await screen.findByText(/Todavía no tienes bloques organizados para esta semana/i);
    expect(screen.getByRole('link', { name: /Organizar mi semana/i })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Revisar organización/i })).toBeNull();
  });
});

describe('MK6-05: Guardia de concurrencia para consumidores montados de saveRecord', () => {
  const webRoot = resolve(__dirname, '..');

  it('ninguna ruta en apps/web/app importa AmbitTasks ni saveRecordLegacyWithoutRevision', () => {
    const appFiles = listTsFiles(join(webRoot, 'app'));
    for (const file of appFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, `${file} no debe importar AmbitTasks`).not.toMatch(/AmbitTasks/);
      expect(content, `${file} no debe usar saveRecordLegacyWithoutRevision`).not.toMatch(/saveRecordLegacyWithoutRevision/);
    }
  });

  it('solo AmbitTasks.tsx referencia saveRecordLegacyWithoutRevision en components/', () => {
    const compFiles = listTsFiles(join(webRoot, 'components'));
    const offenders = compFiles.filter((file) => {
      if (file.endsWith('AmbitTasks.tsx')) return false;
      return readFileSync(file, 'utf8').includes('saveRecordLegacyWithoutRevision');
    });
    expect(offenders).toEqual([]);
  });
});

describe('Evolución incremental: WeeklyHistoryWidget con datos reales', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra estado honesto de información insuficiente con 0 semanas cerradas', () => {
    render(<WeeklyHistoryWidget weeks={[]} />);
    expect(screen.getByText(/Todavía no hay semanas cerradas para comparar/i)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('muestra resumen de 1 semana cerrada sin dibujar serie comparativa ni tendencia', () => {
    render(
      <WeeklyHistoryWidget
        weeks={[
          {
            id: 'w1',
            weekStart: '2026-11-16',
            note: 'Buena cadencia entre lunes y jueves.',
            snapshot: {
              plans: [
                {
                  actions: [
                    {
                      records: [
                        { status: 'DONE' },
                        { status: 'DONE' },
                        { status: 'SKIPPED' },
                        { status: 'NOT_APPLICABLE' },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        ]}
      />,
    );
    expect(screen.getByText('Primera semana cerrada')).toBeTruthy();
    expect(screen.getAllByText(/2 de 3 ocasiones hechas \(67%\)|2 de 3 hechas \(67%\)/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Con menos de dos semanas comparables todavía no se dibuja una serie temporal/i)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renderiza serie accesible con >=2 semanas cerradas y omite denominador inventado en semana sin registros', () => {
    const weeks = [
      {
        id: 'w1',
        weekStart: '2026-11-09',
        note: null,
        snapshot: { plans: [{ actions: [{ records: [{ status: 'DONE' }, { status: 'SKIPPED' }] }] }] },
      },
      {
        id: 'w2',
        weekStart: '2026-11-16',
        note: 'Semana sin registros.',
        snapshot: { plans: [{ actions: [{ records: [] }] }] },
      },
      {
        id: 'w3',
        weekStart: '2026-11-23',
        note: 'Todas cumplidas.',
        snapshot: { plans: [{ actions: [{ records: [{ status: 'DONE' }, { status: 'DONE' }] }] }] },
      },
    ];
    const summarized = summarizeClosedWeeks(weeks);
    expect(summarized[1]!.pct).toBeNull();
    expect(summarized[2]!.pct).toBe(100);

    render(<WeeklyHistoryWidget weeks={weeks} />);
    expect(screen.getByRole('img', { name: /Ejecución de 2 semanas cerradas/i })).toBeTruthy();
    expect(screen.getByText(/Comparación inicial de dos semanas cerradas \(aún sin tendencia consolidada\)/i)).toBeTruthy();
    expect(screen.getByText('Sin acciones contables')).toBeTruthy();
    expect(screen.getByText('Todas cumplidas.')).toBeTruthy();
  });

  it('prioriza el resumen oficial conteo-semanal@1 cuando está disponible', () => {
    const summarized = summarizeClosedWeeks([
      {
        id: 'w-official',
        weekStart: '2026-11-16',
        note: null,
        snapshot: { plans: [] },
        summary: {
          weekStart: '2026-11-16',
          weekEnd: '2026-11-22',
          planId: null,
          scope: 'all',
          done: 3,
          skipped: 1,
          noInformation: 1,
          dueUnmarked: 0,
          upcoming: 0,
          notApplicable: 0,
          totalCounted: 5,
          countingVersion: 'conteo-semanal@1',
        },
      },
    ]);
    expect(summarized[0]!.counted).toBe(5);
    expect(summarized[0]!.done).toBe(3);
    expect(summarized[0]!.noInformation).toBe(1);
    expect(summarized[0]!.pct).toBe(60);
    expect(summarized[0]!.countingVersion).toBe('conteo-semanal@1');
  });

  it('representa huecos temporales explícitos sin graficarlos como cero y permite expandir historial completo', () => {
    const weeks = [
      { id: 'w1', weekStart: '2026-10-05', note: null, snapshot: { plans: [{ actions: [{ weekday: 1, records: [{ status: 'DONE' }] }] }] } },
      // 2026-10-12 ausente (hueco de 1 semana)
      { id: 'w2', weekStart: '2026-10-19', note: null, snapshot: { plans: [{ actions: [{ weekday: 1, records: [{ status: 'DONE' }] }] }] } },
      { id: 'w3', weekStart: '2026-10-26', note: null, snapshot: { plans: [{ actions: [{ weekday: 1, records: [{ status: 'DONE' }] }] }] } },
      { id: 'w4', weekStart: '2026-11-02', note: null, snapshot: { plans: [{ actions: [{ weekday: 1, records: [{ status: 'DONE' }] }] }] } },
    ];
    render(<WeeklyHistoryWidget weeks={weeks} />);
    expect(screen.getByText(/Huecos temporales \(no se cuentan como cero\): 1 semana sin cierre/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver historial completo \(4\)/i })).toBeTruthy();
  });
});

describe('Bloque 1: ContinuityCard contextual en Inicio', () => {
  afterEach(() => {
    cleanup();
  });

  it('muestra aviso principal con motivo, evidencia desplegable, descarte y referencias secundarias', () => {
    const onDismiss = vi.fn();
    render(
      <ContinuityCard
        reading={{
          version: 'continuidad@0.1',
          candidateCount: 2,
          primary: {
            id: 'PURPOSE:p1:PURPOSE_CHANGED',
            version: 'continuidad@0.1',
            type: 'PURPOSE_CHANGED',
            tier: 'ADAPTIVE_RECONSIDERATION',
            priority: 65,
            level: 'INFORM',
            subject: 'PURPOSE',
            subjectId: 'p1',
            eyebrow: 'Tu dirección',
            title: 'Guardaste una dirección nueva',
            rule: 'purpose-link@0.1',
            because: 'El plan sigue citando una revisión anterior de tu dirección.',
            refs: ['purpose:2'],
            missing: [],
            alternatives: ['Mantener el vínculo', 'Ver el plan'],
            requiresDecision: false,
            dismissible: true,
            expiresWhen: 'Al confirmar el vínculo.',
            expiresDigest: 'purpose:p1:2',
            actions: [{ label: 'Ver el plan', href: '/planes/p1', kind: 'primary' }],
            writes: [],
          },
          secondary: [
            {
              id: 'WEEK:2026-11-23:ORGANIZATION_REVIEW_DUE',
              type: 'ORGANIZATION_REVIEW_DUE',
              tier: 'TEMPORAL_REVIEW',
              level: 'INFORM',
              title: 'Tu revisión de organización está lista',
              href: '/semana/organizacion?semana=2026-11-23',
              actionLabel: 'Revisar organización',
            },
          ],
        }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Guardaste una dirección nueva' })).toBeTruthy();
    expect(screen.getByText(/Ver motivo y alternativas/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Tu revisión de organización está lista/i })).toBeTruthy();
    screen.getByRole('button', { name: 'Mantener como está' }).click();
    expect(onDismiss).toHaveBeenCalledWith('PURPOSE:p1:PURPOSE_CHANGED', 'purpose:p1:2');
  });
});
