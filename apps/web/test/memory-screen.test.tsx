/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryScreen } from '@/components/member/MemoryScreen';
import type { MemoryView } from '@/lib/journey-api';

const fetchMemoryMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock('@/lib/auth-storage', () => ({ getAccessToken: () => 'token-test' }));

vi.mock('@/lib/journey-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/journey-api')>('@/lib/journey-api');
  return {
    ...actual,
    fetchMemory: fetchMemoryMock,
  };
});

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
  afterEach(() => {
    cleanup();
    fetchMemoryMock.mockReset();
  });

  it('renders direction history without revision prefix', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    expect(await screen.findByText('Cuidar mi energía')).toBeTruthy();
    expect(screen.queryByText(/v2:/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Tu dirección en el tiempo' })).toBeTruthy();
  });

  it('lists only closed plans in cerrados section', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    await screen.findByText('Plan cerrado');
    expect(screen.queryByText('Plan activo')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Planes cerrados' })).toBeTruthy();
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
    expect(screen.getByText(/Una promesa pequeña/)).toBeTruthy();
  });

  it('shows learning block when closed plan has note', async () => {
    fetchMemoryMock.mockResolvedValue(sample());
    render(<MemoryScreen />);
    await screen.findByText('Necesito cerrar pantallas antes');
    expect(screen.getByRole('heading', { name: 'Lo que aprendiste' })).toBeTruthy();
  });
});
