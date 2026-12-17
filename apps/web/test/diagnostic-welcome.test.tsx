/** @vitest-environment jsdom */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
const replace = vi.fn();
const start = vi.fn();
const state = vi.fn();
const welcomeSeen = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));
vi.mock('@/features/auth/auth-session-provider', () => ({
  useAuthSession: () => ({ status: 'authenticated', refresh: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock('@/components/app-shell/ReviewVersionNote', () => ({ ReviewVersionNote: () => null }));
vi.mock('@/lib/auth/auth-storage', () => ({ getAccessToken: () => 'token' }));
vi.mock('@/lib/api', () => ({
  apiDiagnosticStart: (...args: unknown[]) => start(...args),
  apiDiagnosticState: (...args: unknown[]) => state(...args),
  apiDiagnosticWelcomeSeen: (...args: unknown[]) => welcomeSeen(...args),
}));

import { DiagnosticWelcome } from '@/components/diagnostico/DiagnosticWelcome';

const questionState = (showWelcomeScreen: boolean) => ({
  sessionState: { showWelcomeScreen, currentModuleSlug: 'e-aud-s1' },
  nextStep: { type: 'question', data: {} },
});

describe('DiagnosticWelcome', () => {
  beforeEach(() => {
    push.mockReset();
    replace.mockReset();
    start.mockReset();
    state.mockReset();
    welcomeSeen.mockReset().mockResolvedValue({ success: true });
  });

  it('starts a first session even when start still reports the welcome screen', async () => {
    state.mockRejectedValue(new Error('No diagnostic session found'));
    start.mockImplementation(async () => {
      state.mockResolvedValue(questionState(false));
      return questionState(true);
    });
    render(<DiagnosticWelcome />);
    const button = await screen.findByRole('button', { name: 'Comenzar cuestionario' });
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
    await userEvent.click(button);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/diagnostico/modulo/e-aud-s1/pregunta'));
    expect(push).not.toHaveBeenCalledWith('/diagnostico/bienvenida');
    expect(welcomeSeen).toHaveBeenCalledTimes(2);
  });
});
