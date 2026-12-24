export const ALLOWED_BOOTSTRAP_ENVS = new Set(['local', 'staging', 'beta', 'production']);
export const FORBIDDEN_BOOTSTRAP_DATABASES = new Set(['mk_life_phase3', 'maximuskratos']);
export const BOOTSTRAP_INVITE_ACTOR_ID = 'system:bootstrap_invite' as const;
export const BOOTSTRAP_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function parseDatabaseName(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null;
  } catch {
    return null;
  }
}

export type BootstrapTargetInput = {
  email: string;
  env: string;
  expectedDatabase: string;
  databaseUrl: string;
};

export function assertBootstrapTarget(input: BootstrapTargetInput): {
  email: string;
  env: string;
  expectedDatabase: string;
  actualDatabase: string;
} {
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('INVALID_EMAIL: MK_SUPER_ADMIN_EMAIL must be a valid email address.');
  }

  const env = input.env.trim().toLowerCase();
  if (!ALLOWED_BOOTSTRAP_ENVS.has(env)) {
    throw new Error(
      `INVALID_BOOTSTRAP_ENV: MK_BOOTSTRAP_ENV must be one of ${[...ALLOWED_BOOTSTRAP_ENVS].join(', ')}.`,
    );
  }

  const expectedDatabase = input.expectedDatabase.trim();
  const actualDatabase = parseDatabaseName(input.databaseUrl);
  if (!input.databaseUrl.trim() || !expectedDatabase || !actualDatabase) {
    throw new Error(
      'AMBIGUOUS_DATABASE: DATABASE_URL and MK_BOOTSTRAP_DATABASE must both name the exact target database.',
    );
  }
  if (expectedDatabase !== actualDatabase) {
    throw new Error(
      `DATABASE_MISMATCH: MK_BOOTSTRAP_DATABASE (${expectedDatabase}) must exactly match DATABASE_URL database (${actualDatabase}).`,
    );
  }
  if (FORBIDDEN_BOOTSTRAP_DATABASES.has(actualDatabase) || FORBIDDEN_BOOTSTRAP_DATABASES.has(expectedDatabase)) {
    throw new Error(
      `FORBIDDEN_DATABASE: bootstrap refuses ${actualDatabase}. Use the dedicated private-beta database.`,
    );
  }

  return { email, env, expectedDatabase, actualDatabase };
}
