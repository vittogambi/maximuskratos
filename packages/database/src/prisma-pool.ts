/**
 * Pool budget for every long-lived PrismaClient.
 * Postgres max_connections stays untouched. Each process asks for a small pool
 * so several local API processes can coexist. A URL that already sets
 * connection_limit is left as the operator wrote it.
 */
export const DEFAULT_PRISMA_POOL_SIZE = 4;
export const MAX_PRISMA_POOL_SIZE = 8;

export function resolvePrismaPoolSize(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.MK_PRISMA_POOL_SIZE;
  if (raw == null || raw.trim() === '') return DEFAULT_PRISMA_POOL_SIZE;
  const size = Number(raw);
  if (!Number.isInteger(size) || size < 1 || size > MAX_PRISMA_POOL_SIZE) return DEFAULT_PRISMA_POOL_SIZE;
  return size;
}

export function budgetDatabaseUrl(url: string, poolSize = DEFAULT_PRISMA_POOL_SIZE): string {
  if (/[?&]connection_limit=/.test(url)) return url;
  const limit = Number.isInteger(poolSize) && poolSize >= 1 && poolSize <= MAX_PRISMA_POOL_SIZE
    ? poolSize
    : DEFAULT_PRISMA_POOL_SIZE;
  const joiner = url.includes('?') ? '&' : '?';
  return `${url}${joiner}connection_limit=${limit}&pool_timeout=10`;
}
