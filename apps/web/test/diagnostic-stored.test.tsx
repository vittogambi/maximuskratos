/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DiagnosticStoredScreen } from '@/components/diagnostico/DiagnosticStoredScreen';

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

describe('DiagnosticStoredScreen', () => {
  it('shows the stored reading and routes to profile and direction', () => {
    render(<DiagnosticStoredScreen />);
    expect(screen.getByRole('heading', { name: 'Una mirada a lo que has compartido.' })).toBeTruthy();
    const profile = screen.getAllByRole('link', { name: /Ir a mi Perfil Maestro/ });
    expect(profile.length).toBeGreaterThan(0);
    expect(profile.every((link) => link.getAttribute('href') === '/perfil')).toBe(true);
    expect(screen.getByRole('link', { name: /Mi dirección/ }).getAttribute('href')).toBe('/proposito');
  });
});
