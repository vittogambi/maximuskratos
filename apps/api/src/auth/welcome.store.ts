import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import {
  applyWelcomePatch,
  initialWelcomeState,
  loadWelcome,
  publicWelcome,
  WELCOME_VERSION,
  type WelcomePatch,
  type WelcomeState,
} from './welcome-state';

type SqlClient = PrismaService | Prisma.TransactionClient;

export class WelcomeStoreUnavailable extends Error {
  constructor() {
    super('welcome_state unavailable');
    this.name = 'WelcomeStoreUnavailable';
  }
}

export function isMissingWelcomeColumn(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return text.includes('42703') || (text.includes('welcome_state') && text.includes('does not exist'));
}

let welcomeColumn: 'unknown' | 'ready' | 'missing' = 'unknown';

export async function readWelcome(prisma: PrismaService, userId: string): Promise<WelcomeState | null> {
  if (welcomeColumn === 'missing') return null;
  try {
    const rows = await prisma.$queryRaw<Array<{ welcome_state: unknown }>>`
      SELECT welcome_state FROM users WHERE id = ${userId}
    `;
    welcomeColumn = 'ready';
    return publicWelcome(loadWelcome(rows[0]?.welcome_state ?? null));
  } catch (error) {
    if (isMissingWelcomeColumn(error)) {
      welcomeColumn = 'missing';
      return null;
    }
    throw error;
  }
}

/** Solo rellena NULL. No pisa una cuenta que ya tiene estado. */
export async function writeInitialWelcome(
  prisma: PrismaService,
  userId: string,
  now = new Date().toISOString(),
): Promise<WelcomeState | null> {
  if (welcomeColumn === 'missing') return null;
  const state = initialWelcomeState(now);
  try {
    await prisma.$executeRaw`
      UPDATE users
      SET welcome_state = ${JSON.stringify(state)}::jsonb
      WHERE id = ${userId}
        AND welcome_state IS NULL
    `;
    return state;
  } catch (error) {
    if (isMissingWelcomeColumn(error)) {
      welcomeColumn = 'missing';
      return null;
    }
    throw error;
  }
}

/** Cierra la intro cinematográfica sin marcarla como completada. Lo usa la confirmación de Fundación. */
export async function skipOpenWelcome(
  prisma: SqlClient,
  userId: string,
  now = new Date().toISOString(),
): Promise<void> {
  if (welcomeColumn === 'missing') return;
  try {
    const rows = await prisma.$queryRaw<Array<{ welcome_state: unknown }>>`
      SELECT welcome_state FROM users WHERE id = ${userId} FOR UPDATE
    `;
    const loaded = loadWelcome(rows[0]?.welcome_state ?? null);
    if (loaded.kind === 'foreign') return;
    const current = loaded.kind === 'current' ? loaded.state : null;
    if (current?.status === 'skipped' || current?.status === 'completed') return;
    const applied = applyWelcomePatch(
      loaded,
      {
        version: WELCOME_VERSION,
        status: 'skipped',
        scene: current?.scene ?? 1,
        intent: current?.intent ?? null,
        baseUpdatedAt: current?.updatedAt ?? null,
        confirmIntent: loaded.kind === 'empty',
      },
      now,
    );
    if (!applied.ok || !applied.changed) return;
    const payload = JSON.stringify(applied.state);
    await prisma.$executeRaw`
      UPDATE users
      SET welcome_state = ${payload}::jsonb,
          updated_at = NOW()
      WHERE id = ${userId}
    `;
  } catch (error) {
    if (isMissingWelcomeColumn(error)) {
      welcomeColumn = 'missing';
      return;
    }
    throw error;
  }
}

export async function updateWelcome(
  prisma: PrismaService,
  userId: string,
  patch: WelcomePatch,
  now = new Date().toISOString(),
): Promise<{ state: WelcomeState } | { error: 'stale' | 'forbidden' | 'invalid' }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ welcome_state: unknown }>>`
        SELECT welcome_state FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const applied = applyWelcomePatch(loadWelcome(rows[0]?.welcome_state ?? null), patch, now);
      if (!applied.ok) return { error: applied.code };
      if (applied.changed) {
        const payload = JSON.stringify(applied.state);
        await tx.$executeRaw`
          UPDATE users
          SET welcome_state = ${payload}::jsonb,
              updated_at = NOW()
          WHERE id = ${userId}
        `;
      }
      return { state: applied.state };
    });
  } catch (error) {
    if (isMissingWelcomeColumn(error)) {
      welcomeColumn = 'missing';
      throw new WelcomeStoreUnavailable();
    }
    throw error;
  }
}
