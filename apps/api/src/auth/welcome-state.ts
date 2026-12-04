/**
 * Contrato bienvenida@1.
 * Preferencia de navegación de la cuenta. No es desarrollo, diagnóstico ni onboardingStep.
 * Una versión distinta de bienvenida@1 no obliga a repetir la introducción.
 */

export const WELCOME_VERSION = 'bienvenida@1' as const;

export const WELCOME_STATUSES = ['unseen', 'in_progress', 'skipped', 'completed'] as const;
export const WELCOME_INTENTS = ['organize', 'change', 'know', 'direction', 'explore'] as const;
export const WELCOME_PATCH_STATUSES = ['in_progress', 'skipped', 'completed'] as const;

export type WelcomeStatus = (typeof WELCOME_STATUSES)[number];
export type WelcomeIntent = (typeof WELCOME_INTENTS)[number];
export type WelcomePatchStatus = (typeof WELCOME_PATCH_STATUSES)[number];

export type WelcomeState = {
  version: string;
  status: WelcomeStatus;
  scene: 1 | 2 | 3 | 4;
  intent: WelcomeIntent | null;
  updatedAt: string | null;
};

export type WelcomePatch = {
  version: string;
  status: WelcomePatchStatus;
  scene: number;
  intent: WelcomeIntent | null;
  baseUpdatedAt: string | null;
  confirmIntent: boolean;
};

export type LoadedWelcome =
  | { kind: 'empty' }
  | { kind: 'current'; state: WelcomeState }
  | { kind: 'foreign'; version: string };

export type ApplyWelcomeResult =
  | { ok: true; state: WelcomeState; changed: boolean }
  | { ok: false; code: 'stale' | 'forbidden' | 'invalid' };

const SCENES = new Set([1, 2, 3, 4]);

export function needsIntroduction(state: WelcomeState | null | undefined): boolean {
  if (!state) return false;
  if (state.version !== WELCOME_VERSION) return false;
  return state.status === 'unseen' || state.status === 'in_progress';
}

export function initialWelcomeState(now: string): WelcomeState {
  return {
    version: WELCOME_VERSION,
    status: 'unseen',
    scene: 1,
    intent: null,
    updatedAt: now,
  };
}

function isScene(value: unknown): value is 1 | 2 | 3 | 4 {
  return typeof value === 'number' && SCENES.has(value);
}

function isStatus(value: unknown): value is WelcomeStatus {
  return typeof value === 'string' && (WELCOME_STATUSES as readonly string[]).includes(value);
}

function isIntent(value: unknown): value is WelcomeIntent | null {
  return value === null || (typeof value === 'string' && (WELCOME_INTENTS as readonly string[]).includes(value));
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

export function loadWelcome(raw: unknown): LoadedWelcome {
  if (raw == null) return { kind: 'empty' };
  const record = asRecord(raw);
  if (!record) return { kind: 'empty' };
  const version = record.version;
  if (typeof version !== 'string' || version.length === 0 || version.length > 64) return { kind: 'empty' };
  if (version !== WELCOME_VERSION) return { kind: 'foreign', version };
  const intent = record.intent ?? null;
  if (!isStatus(record.status) || !isScene(record.scene) || !isIntent(intent)) {
    return { kind: 'empty' };
  }
  const updatedAt = record.updatedAt;
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return { kind: 'empty' };
  return {
    kind: 'current',
    state: {
      version,
      status: record.status,
      scene: record.scene,
      intent,
      updatedAt,
    },
  };
}

export function publicWelcome(loaded: LoadedWelcome): WelcomeState | null {
  if (loaded.kind === 'current') return loaded.state;
  if (loaded.kind === 'foreign') {
    return {
      version: loaded.version,
      status: 'completed',
      scene: 1,
      intent: null,
      updatedAt: null,
    };
  }
  return null;
}

export function applyWelcomePatch(loaded: LoadedWelcome, patch: WelcomePatch, now: string): ApplyWelcomeResult {
  if (patch.version !== WELCOME_VERSION) return { ok: false, code: 'invalid' };
  if (!isScene(patch.scene)) return { ok: false, code: 'invalid' };
  if (!isIntent(patch.intent)) return { ok: false, code: 'invalid' };
  if (loaded.kind === 'foreign') return { ok: false, code: 'forbidden' };

  const current = loaded.kind === 'current' ? loaded.state : null;
  const base = current?.updatedAt ?? null;
  if (patch.baseUpdatedAt !== base) return { ok: false, code: 'stale' };

  if (!current) {
    if (patch.status === 'in_progress' || !patch.confirmIntent) return { ok: false, code: 'forbidden' };
    return {
      ok: true,
      changed: true,
      state: {
        version: WELCOME_VERSION,
        status: patch.status === 'skipped' ? 'skipped' : 'completed',
        scene: patch.scene,
        intent: patch.intent,
        updatedAt: now,
      },
    };
  }

  if (patch.status === 'in_progress' && (current.status === 'completed' || current.status === 'skipped')) {
    return { ok: false, code: 'forbidden' };
  }

  if (current.status === 'completed' || current.status === 'skipped') {
    const intentChange = patch.intent !== current.intent;
    const statusChange = patch.status !== current.status;
    const sceneChange = patch.scene !== current.scene;
    if (!intentChange && !statusChange && !sceneChange) {
      return { ok: true, changed: false, state: current };
    }
    if (!patch.confirmIntent) return { ok: false, code: 'forbidden' };
    return {
      ok: true,
      changed: true,
      state: {
        version: WELCOME_VERSION,
        status: patch.status === 'skipped' ? 'skipped' : 'completed',
        scene: patch.scene,
        intent: patch.intent,
        updatedAt: now,
      },
    };
  }

  if (patch.status === 'skipped') {
    return {
      ok: true,
      changed: true,
      state: {
        version: WELCOME_VERSION,
        status: 'skipped',
        scene: patch.scene,
        intent: current.intent,
        updatedAt: now,
      },
    };
  }

  if (patch.status === 'completed') {
    return {
      ok: true,
      changed: true,
      state: {
        version: WELCOME_VERSION,
        status: 'completed',
        scene: patch.scene,
        intent: patch.intent,
        updatedAt: now,
      },
    };
  }

  if (current.status === 'in_progress' && current.scene === patch.scene) {
    return { ok: true, changed: false, state: current };
  }

  return {
    ok: true,
    changed: true,
    state: {
      version: WELCOME_VERSION,
      status: 'in_progress',
      scene: patch.scene,
      intent: current.intent,
      updatedAt: now,
    },
  };
}

export function databaseNameFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    if (!name || name.includes('/')) return null;
    return name;
  } catch {
    return null;
  }
}

export function assertDisposableDatabase(url: string, expected = 'mk_m12'): void {
  const name = databaseNameFromUrl(url);
  if (name !== expected) {
    throw new Error(`Operación rechazada: la base no es ${expected}.`);
  }
}
