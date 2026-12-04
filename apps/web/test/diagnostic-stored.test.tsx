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
  it('shows primary inicio and secondary diseñar with shell classes', () => {
    render(<DiagnosticStoredScreen />);
    expect(screen.getByRole('heading', { name: 'Tus respuestas quedaron guardadas' })).toBeTruthy();
    const primary = screen.getByRole('link', { name: /Volver a Inicio/ });
    expect(primary.getAttribute('href')).toBe('/panel');
    const secondary = screen.getByRole('link', { name: 'Diseñar un plan' });
    expect(secondary.getAttribute('href')).toBe('/disenar');
    const links = primary.closest('.dk-stage__nav')?.querySelectorAll('a');
    expect(links?.[0]).toBe(primary);
    expect(links?.[1]).toBe(secondary);
  });
});
