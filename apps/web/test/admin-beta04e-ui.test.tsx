// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSistemaPage from '@/app/admin/sistema/page';

vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({
    status: 'authenticated',
    user: { id: 'sa-1', email: 'super@fixtures.mk.invalid', role: 'SUPER_ADMIN' },
  }),
}));

vi.mock('@/lib/auth/auth-storage', () => ({
  getAccessToken: () => 'test-super-token',
}));

const fetchAdminSystemMock = vi.fn();

vi.mock('@/features/admin/admin-ops-api', () => ({
  fetchAdminSystem: (...args: unknown[]) => fetchAdminSystemMock(...args),
}));

describe('BETA-04E: Sistema humanizado', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    fetchAdminSystemMock.mockResolvedValue({
      checkedAt: '2026-12-24T19:00:00.000Z',
      build: {
        service: 'maximus-kratos-api',
        commit: 'abc1234',
        branch: 'life/foundation-progression',
        dirty: true,
        builtAt: '2026-12-24T18:50:00.000Z',
        environment: 'development',
        source: 'runtime-git',
      },
      clock: { mode: 'Real (America/Santiago)', civilToday: '2026-12-24' },
      services: [
        { id: 'api', label: 'API', state: 'OPERATIVO', detail: 'Respondiendo peticiones autenticadas.' },
        { id: 'database', label: 'PostgreSQL', state: 'OPERATIVO', detail: 'Conexión verificada.' },
        { id: 'worker', label: 'Procesador de avisos', state: 'OPERATIVO', detail: 'El procesador registró actividad reciente.' },
      ],
      worker: {
        lastRunAt: '2026-12-24T18:55:00.000Z',
        status: 'OK',
        processedCount: 3,
        failedCount: 0,
      },
      queues: { pendingNotifications: 2, failedNotifications: 1, pendingWebhooks: 0 },
      integrations: [
        { id: 'life_slice', label: 'Fundación y Semana', state: 'OPERATIVO', detail: 'Fundación y Semana están disponibles en este entorno.' },
        { id: 'mail_recovery', label: 'Recuperación por correo', state: 'SIN_CONFIGURAR', detail: 'La recuperación por correo no está disponible porque el envío externo no está configurado.' },
        { id: 'commercial', label: 'Catálogo y cobros', state: 'DESHABILITADO', detail: 'El catálogo es informativo. No hay cobros reales.' },
        { id: 'notification_channels', label: 'Avisos internos', state: 'OPERATIVO', detail: 'Los avisos se muestran dentro de la aplicación. No hay envío externo.' },
      ],
      technical: [{ label: 'Commit', value: 'abc1234' }],
    });
  });

  it('shows readable version, separated queues, and human integration copy', async () => {
    render(<AdminSistemaPage />);
    await waitFor(() => {
      expect(screen.getAllByText('abc1234').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Avisos pendientes')).toBeTruthy();
    expect(screen.getByText('Avisos fallidos')).toBeTruthy();
    expect(screen.getAllByText('Fundación y Semana').length).toBeGreaterThan(0);
    expect(screen.getByText('Desarrollo · Con cambios locales')).toBeTruthy();
    expect(screen.queryByText(/Life Slice/)).toBeNull();
    expect(screen.queryByText(/RESEND_API_KEY/)).toBeNull();
    expect(screen.getByText('Ver lista técnica permitida')).toBeTruthy();
  });
});
