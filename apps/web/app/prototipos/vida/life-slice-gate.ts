const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost']);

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

export function lifeSliceEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.MK_LIFE_SLICE !== '1') return false;
  if (env.MK_LIFE_DATABASE !== 'mk_life_phase1') return false;
  const target = parseDatabaseTarget(env.DATABASE_URL);
  if (!target.host || !ALLOWED_HOSTS.has(target.host)) return false;
  if (target.port !== '5433') return false;
  if (target.name !== 'mk_life_phase1') return false;
  return true;
}
