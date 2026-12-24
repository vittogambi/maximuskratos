import { PrismaClient } from '@prisma/client';
import { budgetDatabaseUrl, resolvePrismaPoolSize } from './prisma-pool';

export { PrismaClient, Role } from '@prisma/client';
export {
  BOOTSTRAP_ACTOR_ID,
  bootstrapFirstSuperAdmin,
  parseDatabaseName,
  type BootstrapSuperAdminInput,
  type BootstrapSuperAdminResult,
} from './promote-super-admin';
export { BOOTSTRAP_INVITE_ACTOR_ID } from './bootstrap-target';
export {
  issueBootstrapInvitation,
  type IssueBootstrapInvitationInput,
  type IssueBootstrapInvitationResult,
} from './issue-bootstrap-invitation';
export { budgetDatabaseUrl, resolvePrismaPoolSize, DEFAULT_PRISMA_POOL_SIZE, MAX_PRISMA_POOL_SIZE } from './prisma-pool';
export { ensureDiagnosticCatalog, ensureDiagnosticV1 } from './bootstrap-diagnostic';
export { ensureFormulariosXPaso, FORMULARIOS_X_PASO_REF } from './formularios-previos';
export { ensureFormularioCompleto, FORMULARIO_COMPLETO_REF, FORMULARIO_COMPLETO_VERSION } from './formulario-completo';

let prisma: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (!prisma) {
    const url = process.env.DATABASE_URL;
    prisma = url
      ? new PrismaClient({ datasourceUrl: budgetDatabaseUrl(url, resolvePrismaPoolSize()) })
      : new PrismaClient();
  }
  return prisma;
}
