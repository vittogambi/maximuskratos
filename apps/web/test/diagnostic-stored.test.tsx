/** @vitest-environment jsdom */
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DiagnosticStoredScreen } from '@/features/diagnostic/DiagnosticStoredScreen';

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('DiagnosticStoredScreen', () => {
  it('shows the stored reading and routes to direction and design', () => {
    render(<DiagnosticStoredScreen />);
    expect(screen.getByRole('heading', { name: 'Una mirada a lo que has compartido.' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mi dirección/ }).getAttribute('href')).toBe('/proposito');
    expect(screen.getByRole('link', { name: /Diseñar un cambio/ }).getAttribute('href')).toBe('/disenar');
  });
});