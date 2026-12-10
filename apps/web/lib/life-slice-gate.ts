const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost']);
const AUTHORIZED_DATABASES = new Set(['mk_life_phase1', 'mk_life_phase2c', 'mk_life_phase3']);

export function parseDatabaseTarget(url: string | undefined): { host: string | null; port: string | null; name: string | null } {
  if (!url) return { host: null, port: null, name: null };
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname || null,
      port: parsed.port || null,
      name: decodeURIComponent(parsed.pathname.replace(/^\//, '')).split('/')[0] || null,
    };
  } catch {
    return { host: null, port: null, name: null };
  }
}

function readEnv(env?: Record<string, string | undefined>) {
  const source = env ?? process.env;
  return {
    MK_LIFE_SLICE: source['MK_LIFE_SLICE'],
    MK_LIFE_DATABASE: source['MK_LIFE_DATABASE'],
    DATABASE_URL: source['DATABASE_URL'],
  };
}

export function lifeSliceEnabled(env?: Record<string, string | undefined>): boolean {
  const resolved = readEnv(env);
  if (resolved.MK_LIFE_SLICE !== '1') return false;
  const named = resolved.MK_LIFE_DATABASE;
  if (!named || !AUTHORIZED_DATABASES.has(named)) return false;
  const target = parseDatabaseTarget(resolved.DATABASE_URL);
  if (!target.host || !ALLOWED_HOSTS.has(target.host)) return false;
  if (target.port !== '5433') return false;
  if (target.name !== named) return false;
  return true;
}

export function lifeLabEnabled(env?: Record<string, string | undefined>): boolean {
  const source = env ?? process.env;
  return source['MK_LIFE_LAB'] === '1' && lifeSliceEnabled(env);
}
