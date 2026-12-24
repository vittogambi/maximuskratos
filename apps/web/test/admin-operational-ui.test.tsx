// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemberDossierScreen } from '@/features/admin/member-dossier-screen';

const replaceMock = vi.fn();
let currentSearch = '';

vi.mock('next/navigation', () => ({
  useParams: () => ({ userId: 'member-1' }),
  usePathname: () => '/admin/users/member-1/recorrido',
  useRouter: () => ({ replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

vi.mock('@/lib/auth/auth-storage', () => ({
  getAccessToken: () => 'test-admin-token',
}));

vi.mock('@/features/admin/recorrido-screen', () => ({
  RecorridoScreen: () => <div data-testid="diagnostic-recorrido">Recorrido diagnóstico</div>,
}));

const fetchOverviewMock = vi.fn();
const fetchNotesMock = vi.fn();
const createNoteMock = vi.fn();
const triggerResetMock = vi.fn();

vi.mock('@/features/admin/admin-ops-api', () => ({
  fetchMemberOverview: (...args: unknown[]) => fetchOverviewMock(...args),
  fetchMemberLife: vi.fn(),
  fetchMemberPlans: vi.fn(),
  fetchMemberTimeline: vi.fn(),
  fetchMemberNotes: (...args: unknown[]) => fetchNotesMock(...args),
  createMemberNote: (...args: unknown[]) => createNoteMock(...args),
  triggerMemberPasswordReset: (...args: unknown[]) => triggerResetMock(...args),
}));

const SAMPLE_OVERVIEW = {
  account: {
    id: 'member-1',
    email: 'ana@example.com',
    role: 'USER',
    onboardingStep: 'TERMS_PENDING',
    createdAt: '2026-12-20T12:00:00.000Z',
    subscriptionStatus: 'TRIAL',
    trialEnd: null,
    currentPeriodEnd: null,
  },
  summary: {
    foundation: { confirmed: false, confirmedAt: null, hasDraft: false, draftUpdatedAt: null },
    habitualActivitiesCount: 0,
    plans: { total: 0, active: 0, preparing: 0 },
    exploration: { sessionsCount: 0, completedSessionsCount: 0, responsesCount: 0, state: 'NOT_STARTED' as const },
    alertsCount: 0,
    notesCount: 0,
    weekReviewsCount: 0,
  },
};

describe('BETA-03C: MemberDossierScreen operational UI', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    currentSearch = '';
  });

  it('renders clear Resumen for a newly registered member with no forbidden member-edit actions', async () => {
    fetchOverviewMock.mockResolvedValue(SAMPLE_OVERVIEW);
    render(<MemberDossierScreen />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ana@example.com' })).toBeTruthy();
    });
    expect(screen.getByText('Aún sin comenzar')).toBeTruthy();
    expect(screen.getByText('0 activos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /editar respuesta|impersonar|borrar cuenta/i })).toBeNull();
  });

  it('preserves written note on save failure and displays honest provider status on password reset', async () => {
    currentSearch = 'seccion=soporte';
    fetchOverviewMock.mockResolvedValue(SAMPLE_OVERVIEW);
    fetchNotesMock.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 });
    createNoteMock.mockRejectedValueOnce(new Error('Fallo temporal de red'));
    triggerResetMock.mockResolvedValue({
      status: 'not_configured',
      message: 'El envío de correo no está configurado en este entorno (falta RESEND_API_KEY). No se envió el enlace.',
      requestedAt: '2026-12-24T14:00:00.000Z',
    });

    render(<MemberDossierScreen />);

    await waitFor(() => {
      expect(screen.getByText('Notas internas')).toBeTruthy();
    });

    const textarea = screen.getByPlaceholderText('Describe la consulta o el seguimiento pendiente.') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Llamar el lunes por acceso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nota' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Fallo temporal de red');
    });
    // Draft preserved after error
    expect(textarea.value).toBe('Llamar el lunes por acceso');

    // Password reset requires confirmation and shows honest provider status
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace de recuperación' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Confirmar envío' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar envío' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('RESEND_API_KEY');
    });
  });

  it('shows recoverable error with Reintentar when overview fails to load', async () => {
    fetchOverviewMock.mockRejectedValueOnce(new Error('Error de servidor'));
    render(<MemberDossierScreen />);

    await waitFor(() => {
      expect(screen.getByText('No pudimos cargar esta información')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });
});
