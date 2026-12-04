import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { databaseNameFromUrl } from '../src/auth/welcome-state';
import { updateWelcome } from '../src/auth/welcome.store';
import type { PrismaService } from '../src/prisma/prisma.service';

const url = process.env.DATABASE_URL ?? '';
const dbName = databaseNameFromUrl(url);
const enabled = dbName === 'mk_m12' || dbName === 'mk_m121' || dbName === 'mk_m122' || dbName === 'mk_m123' || dbName === 'mk_m124' || dbName === 'mk_m125' || dbName === 'mk_m126';

describe.skipIf(!enabled)('bienvenida@1 concurrencia sobre base aislada', () => {
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const store = prisma as unknown as PrismaService;
  const userId = '11111111-1111-4111-8111-111111111111';

  afterAll(async () => {
    if (!enabled) return;
    await prisma.$executeRaw`DELETE FROM users WHERE id = ${userId}`;
    await prisma.$disconnect();
  });

  it('una escritura atrasada no revierte completed', async () => {
    await prisma.$executeRaw`DELETE FROM users WHERE id = ${userId}`;
    await prisma.$executeRaw`
      INSERT INTO users (id, email, password_hash, updated_at, welcome_state)
      VALUES (
        ${userId},
        ${'m12.welcome.lock@fixtures.mk.invalid'},
        'hash',
        NOW(),
        ${JSON.stringify({
          version: 'bienvenida@1',
          status: 'in_progress',
          scene: 2,
          intent: null,
          updatedAt: '2026-12-03T18:00:00.000Z',
        })}::jsonb
      )
    `;
    const base = '2026-12-03T18:00:00.000Z';
    const completed = await updateWelcome(store, userId, {
      version: 'bienvenida@1',
      status: 'completed',
      scene: 4,
      intent: 'organize',
      baseUpdatedAt: base,
      confirmIntent: true,
    });
    const late = await updateWelcome(store, userId, {
      version: 'bienvenida@1',
      status: 'in_progress',
      scene: 1,
      intent: null,
      baseUpdatedAt: base,
      confirmIntent: false,
    });
    expect('state' in completed).toBe(true);
    expect('error' in late && (late.error === 'stale' || late.error === 'forbidden')).toBe(true);
    const rows = await prisma.$queryRaw<Array<{ welcome_state: { status: string; intent: string | null } }>>`
      SELECT welcome_state FROM users WHERE id = ${userId}
    `;
    expect(rows[0]?.welcome_state.status).toBe('completed');
    expect(rows[0]?.welcome_state.intent).toBe('organize');
  });
});
