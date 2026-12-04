import { describe, expect, it } from 'vitest';
import { budgetDatabaseUrl, resolvePrismaPoolSize } from '../../../packages/database/src/prisma-pool';

describe('presupuesto de conexiones Prisma', () => {
  it('agrega un tope chico cuando la URL no lo trae', () => {
    expect(budgetDatabaseUrl('postgresql://mk@127.0.0.1:5433/mk_m10', 4))
      .toBe('postgresql://mk@127.0.0.1:5433/mk_m10?connection_limit=4&pool_timeout=10');
  });

  it('respeta un connection_limit que ya escribió el operador', () => {
    const url = 'postgresql://mk@127.0.0.1:5433/mk_m10?connection_limit=2&schema=public';
    expect(budgetDatabaseUrl(url, 4)).toBe(url);
  });

  it('un valor fuera de 1 a 8 vuelve al presupuesto por defecto', () => {
    expect(resolvePrismaPoolSize({ MK_PRISMA_POOL_SIZE: '20' } as NodeJS.ProcessEnv)).toBe(4);
    expect(resolvePrismaPoolSize({ MK_PRISMA_POOL_SIZE: '0' } as NodeJS.ProcessEnv)).toBe(4);
    expect(resolvePrismaPoolSize({ MK_PRISMA_POOL_SIZE: '8' } as NodeJS.ProcessEnv)).toBe(8);
    expect(resolvePrismaPoolSize({} as NodeJS.ProcessEnv)).toBe(4);
  });
});
