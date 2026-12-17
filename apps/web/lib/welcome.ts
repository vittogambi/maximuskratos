/**
 * Cliente de bienvenida@1. El servidor es la fuente de verdad.
 * El pase en sessionStorage solo evita un bucle si el PATCH falla, y se borra al cerrar sesión.
 */

import { lifeSliceEnabled } from '@/lib/life/life-slice-gate';

export const WELCOME_VERSION = 'bienvenida@1' as const;

export const WELCOME_INTENTS = ['organize', 'change', 'know', 'direction', 'explore'] as const;

export type WelcomeIntent = (typeof WELCOME_INTENTS)[number];

export type WelcomeState = {
  version: string;
  status: 'unseen' | 'in_progress' | 'skipped' | 'completed';
  scene: 1 | 2 | 3 | 4;
  intent: WelcomeIntent | null;
  updatedAt: string | null;
};

export type WelcomePass = {
  status: 'skipped' | 'completed' | 'in_progress';
  scene: 1 | 2 | 3 | 4;
  intent: WelcomeIntent | null;
  pending: boolean;
};

const PASS_PREFIX = 'mk-welcome-pass:';

export function needsIntroduction(state: WelcomeState | null | undefined): boolean {
  if (!state) return false;
  if (state.version !== WELCOME_VERSION) return false;
  return state.status === 'unseen' || state.status === 'in_progress';
}

export function passKey(userId: string): string {
  return `${PASS_PREFIX}${userId}`;
}

export function readWelcomePass(userId: string): WelcomePass | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(passKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as WelcomePass;
    if (!parsed || (parsed.status !== 'skipped' && parsed.status !== 'completed' && parsed.status !== 'in_progress')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeWelcomePass(userId: string, pass: WelcomePass): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(passKey(userId), JSON.stringify(pass));
}

export function clearWelcomePass(userId: string): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(passKey(userId));
}

export function clearAllWelcomePasses(): void {
  if (typeof window === 'undefined') return;
  const keys: string[] = [];
  for (let i = 0; i < window.sessionStorage.length; i += 1) {
    const key = window.sessionStorage.key(i);
    if (key?.startsWith(PASS_PREFIX)) keys.push(key);
  }
  for (const key of keys) window.sessionStorage.removeItem(key);
}

export function passBlocksIntroduction(pass: WelcomePass | null): boolean {
  return pass?.status === 'skipped' || pass?.status === 'completed';
}

export function shouldOpenWelcome(
  state: WelcomeState | null | undefined,
  userId: string | undefined,
): boolean {
  if (!needsIntroduction(state)) return false;
  if (!userId) return true;
  return !passBlocksIntroduction(readWelcomePass(userId));
}

/** Auto-open cinematic home intro. Confirmed Life foundation is a real contract, not a new flag. */
export function shouldHoldWelcomeOnHome(input: {
  pathname: string;
  welcome: WelcomeState | null | undefined;
  userId: string | undefined;
  foundationConfirmed: boolean;
  lifeSlice: boolean;
}): boolean {
  if (input.pathname !== '/panel') return false;
  if (!shouldOpenWelcome(input.welcome, input.userId)) return false;
  if (input.foundationConfirmed) return false;
  return true;
}

export type WelcomeDestination = {
  intent: WelcomeIntent;
  href: string;
  label: string;
  line: string;
};

export const WELCOME_DESTINATIONS: readonly WelcomeDestination[] = [
  {
    intent: 'organize',
    href: '/semana/organizar',
    label: 'Organizar mi semana',
    line: 'Haz espacio para tus compromisos, descanso y prioridades.',
  },
  {
    intent: 'change',
    href: '/disenar',
    label: 'Crear un plan',
    line: 'Convierte un cambio que deseas en un plan concreto.',
  },
  {
    intent: 'know',
    href: '/explorar',
    label: 'Elegir un ámbito',
    line: 'Explora los cuatro ámbitos de tu vida a tu ritmo.',
  },
  {
    intent: 'direction',
    href: '/proposito',
    label: 'Ir a mi dirección',
    line: 'Escribe con tus palabras qué importa y hacia dónde quieres ir.',
  },
  {
    intent: 'explore',
    href: '/panel',
    label: 'Entrar a Inicio',
    line: 'Recorre tu espacio personal por tu cuenta.',
  },
] as const;

export function destinationFor(intent: WelcomeIntent): WelcomeDestination {
  const found = WELCOME_DESTINATIONS.find((item) => item.intent === intent) ?? WELCOME_DESTINATIONS[0];
  if (intent === 'organize' && lifeSliceEnabled()) {
    return {
      ...found,
      href: '/semana',
      label: 'Ver mi semana',
      line: 'Revisa cómo quedó organizada tu semana habitual.',
    };
  }
  return found;
}

export const TERRITORIES = [
  {
    slug: 'MENTALIDAD',
    concept: 'territory.mentalidad',
    label: 'Mentalidad',
    line: 'Hábitos, creencias y forma de decidir.',
  },
  {
    slug: 'RELACIONES',
    concept: 'territory.relaciones',
    label: 'Relaciones',
    line: 'Vínculos que construyes y cuidas.',
  },
  {
    slug: 'FINANZAS',
    concept: 'territory.finanzas',
    label: 'Finanzas',
    line: 'Orden y prioridades sobre el dinero.',
  },
  {
    slug: 'SALUD_FISICA',
    concept: 'territory.salud_fisica',
    label: 'Salud física',
    line: 'Energía, descanso y cuidados básicos.',
  },
] as const;

export function territoryHref(slug: string): string {
  return `/ambito/${encodeURIComponent(slug)}?fase=descubre`;
}
