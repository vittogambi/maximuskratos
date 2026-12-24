import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { getApiBuildIdentity } from '../health/build-identity';
import { civilDateInSantiago, isTestClockAllowed } from '../journey/journey-clock';
import { evaluateLifeGate } from '../journey/life/life-slice-gate';
import { isEarlyAccessMode } from '../product-phase';
import { PrismaService } from '../prisma/prisma.service';

export type SystemComponentState =
  | 'OPERATIVO'
  | 'DEGRADADO'
  | 'NO_DISPONIBLE'
  | 'SIN_CONFIGURAR'
  | 'DESHABILITADO'
  | 'SIN_INFORMACION';

const ALLOWED_META_KEYS = new Set([
  'operation',
  'mechanism',
  'previousRole',
  'newRole',
  'deliveryStatus',
  'planCode',
  'planId',
  'trialDays',
  'length',
  'env',
]);

function clampInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseIsoBoundary(raw: string | undefined, endOfDay: boolean): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  const dt = new Date(`${raw.trim()}${suffix}`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function whitelistMeta(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ALLOWED_META_KEYS.has(key)) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

export function translateAuditAction(resource: string, meta: Record<string, string | number | boolean>): string {
  const op = typeof meta.operation === 'string' ? meta.operation : '';
  if (resource === 'role_change') {
    if (op === 'PROMOTE_TO_ADMIN' || meta.newRole === 'ADMIN') return 'Concedió acceso administrativo';
    if (op === 'DEMOTE_TO_USER' || meta.newRole === 'USER') return 'Retiró acceso administrativo';
    return 'Actualizó un rol';
  }
  if (resource === 'role_bootstrap') return 'Bootstrap inicial de Superadmin';
  if (resource === 'member_overview') return 'Consultó el resumen del miembro';
  if (resource === 'member_life') return 'Consultó la rutina y semana';
  if (resource === 'member_plans') return 'Consultó los planes';
  if (resource === 'member_timeline') return 'Consultó el recorrido';
  if (resource === 'member_notes_read') return 'Consultó notas internas';
  if (resource === 'member_note_create') return 'Añadió una nota interna';
  if (resource === 'member_password_reset') return 'Solicitó recuperación de acceso';
  if (resource === 'catalog_plan_create') return 'Creó un plan en el catálogo';
  if (resource === 'catalog_plan_update') return 'Actualizó el catálogo';
  if (resource === 'billing_settings_update') return 'Actualizó el período de prueba';
  if (resource === 'beta_invitation') {
    if (op === 'authorize') return 'Autorizó un correo para la beta';
    if (op === 'revoke') return 'Revocó una invitación de beta';
    if (op === 'reissue') return 'Reemitió una invitación de beta';
    if (op === 'bootstrap_authorize') return 'Emitió la invitación inicial de bootstrap';
    if (op === 'bootstrap_reissue') return 'Reemitió la invitación inicial de bootstrap';
    return 'Actualizó el acceso beta';
  }
  if (resource === 'alerts_reconstruct') return 'Reconstruyó alertas';
  if (resource.includes('alert')) return 'Consultó alertas';
  if (resource.includes('response')) return 'Consultó respuestas diagnósticas';
  if (resource.includes('journey')) return 'Consultó el diagnóstico';
  return 'Consulta administrativa';
}

export type AuditLogsQuery = {
  from?: string;
  to?: string;
  actor?: string;
  target?: string;
  resource?: string;
  page?: string;
  pageSize?: string;
};

@Injectable()
export class AdminSystemService {
  constructor(private readonly prisma: PrismaService) {}

  async listAuditLogs(query: AuditLogsQuery = {}) {
    const page = clampInt(query.page, 1, 1, 500);
    const pageSize = clampInt(query.pageSize, 25, 1, 50);

    const and: Prisma.AdminAccessLogWhereInput[] = [];

    const fromDate = parseIsoBoundary(query.from, false);
    if (fromDate) and.push({ createdAt: { gte: fromDate } });
    const toDate = parseIsoBoundary(query.to, true);
    if (toDate) and.push({ createdAt: { lte: toDate } });

    const resource = query.resource?.trim();
    if (resource && resource !== 'ALL') {
      and.push({ resource });
    }

    const actorQ = query.actor?.trim();
    if (actorQ) {
      const matchedActors = await this.prisma.user.findMany({
        where: { email: { contains: actorQ, mode: 'insensitive' } },
        take: 50,
        select: { id: true },
      });
      const ids = matchedActors.map((u) => u.id);
      and.push({
        OR: [
          { actorId: { contains: actorQ, mode: 'insensitive' } },
          ...(ids.length > 0 ? [{ actorId: { in: ids } }] : []),
        ],
      });
    }

    const targetQ = query.target?.trim();
    if (targetQ) {
      const matchedTargets = await this.prisma.user.findMany({
        where: { email: { contains: targetQ, mode: 'insensitive' } },
        take: 50,
        select: { id: true },
      });
      const ids = matchedTargets.map((u) => u.id);
      and.push({
        OR: [
          { targetUserId: { contains: targetQ, mode: 'insensitive' } },
          ...(ids.length > 0 ? [{ targetUserId: { in: ids } }] : []),
        ],
      });
    }

    const where: Prisma.AdminAccessLogWhereInput = and.length > 0 ? { AND: and } : {};

    const [total, rows] = await Promise.all([
      this.prisma.adminAccessLog.count({ where }),
      this.prisma.adminAccessLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          actorId: true,
          targetUserId: true,
          resource: true,
          resourceId: true,
          requestId: true,
          meta: true,
          createdAt: true,
        },
      }),
    ]);

    const userIds = [
      ...new Set(
        rows
          .flatMap((r) => [r.actorId, r.targetUserId])
          .filter((id) => Boolean(id) && !id.startsWith('system:')),
      ),
    ];
    const users =
      userIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, email: true, role: true },
          })
        : [];
    const userById = new Map(users.map((u) => [u.id, u]));

    const items = rows.map((row) => {
      const details = whitelistMeta(row.meta);
      const actorUser = userById.get(row.actorId);
      const targetUser = userById.get(row.targetUserId);
      const outcome =
        typeof details.deliveryStatus === 'string'
          ? details.deliveryStatus
          : null;

      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        actor: {
          id: row.actorId,
          label: row.actorId.startsWith('system:')
            ? 'Sistema (bootstrap)'
            : actorUser?.email ?? row.actorId,
          role: actorUser?.role ?? null,
        },
        target: {
          id: row.targetUserId,
          label: targetUser?.email ?? row.targetUserId,
        },
        resource: row.resource,
        resourceId: row.resourceId,
        actionLabel: translateAuditAction(row.resource, details),
        outcome,
        requestId: row.requestId,
        details,
      };
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      coverageNote:
        'Registra lecturas y acciones administrativas confirmadas. No constituye un historial exhaustivo de intentos rechazados.',
    };
  }

  async systemHealth() {
    const checkedAt = new Date().toISOString();
    const gate = evaluateLifeGate(process.env);
    const earlyAccess = isEarlyAccessMode();
    const deterministicClock = Boolean(process.env.MK_CLOCK_DAY && isTestClockAllowed(process.env));
    const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
    const workerDisabled = process.env.MK_WORKER_DISABLED === 'true' || process.env.MK_WORKER_DISABLED === '1';

    let dbState: SystemComponentState = 'OPERATIVO';
    let workerState: SystemComponentState = workerDisabled ? 'DESHABILITADO' : 'SIN_INFORMACION';
    let workerHeartbeat: {
      lastRunAt: string | null;
      status: string;
      processedCount: number;
      failedCount: number;
    } = {
      lastRunAt: null,
      status: workerDisabled ? 'DESHABILITADO' : 'SIN_EJECUCION',
      processedCount: 0,
      failedCount: 0,
    };
    let queues = {
      pendingNotifications: 0,
      failedNotifications: 0,
      pendingWebhooks: 0,
    };

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const [hb, pendingNotifs, failedNotifs, pendingWebhooks] = await Promise.all([
        this.prisma.workerHeartbeat.findUnique({ where: { workerName: 'notifications-dispatcher' } }),
        this.prisma.notificationItem.count({ where: { status: 'PENDING' } }),
        this.prisma.notificationItem.count({ where: { status: 'FAILED' } }),
        this.prisma.billingWebhookEvent.count({ where: { status: 'PENDING' } }),
      ]);
      queues = {
        pendingNotifications: pendingNotifs,
        failedNotifications: failedNotifs,
        pendingWebhooks,
      };
      if (!workerDisabled && hb) {
        workerHeartbeat = {
          lastRunAt: hb.lastRunAt.toISOString(),
          status: hb.status,
          processedCount: hb.processedCount,
          failedCount: hb.failedCount,
        };
        const ageMs = Date.now() - hb.lastRunAt.getTime();
        workerState = hb.status === 'ERROR' || ageMs > 15 * 60 * 1000 ? 'DEGRADADO' : 'OPERATIVO';
      }
    } catch {
      dbState = 'NO_DISPONIBLE';
      workerState = 'NO_DISPONIBLE';
    }

    const build = getApiBuildIdentity();
    const environment = process.env.MK_APP_ENV || process.env.NODE_ENV || 'development';

    return {
      checkedAt,
      build: {
        service: 'maximus-kratos-api',
        commit: build.commit,
        branch: build.branch,
        dirty: build.dirty,
        builtAt: build.builtAt,
        environment,
        source: build.source,
      },
      clock: {
        mode: deterministicClock ? 'Determinista (prueba)' : 'Real (America/Santiago)',
        civilToday: deterministicClock
          ? process.env.MK_CLOCK_DAY ?? civilDateInSantiago(new Date())
          : civilDateInSantiago(new Date()),
      },
      services: [
        {
          id: 'api',
          label: 'API',
          state: 'OPERATIVO' as SystemComponentState,
          detail: 'Respondiendo peticiones autenticadas.',
        },
        {
          id: 'database',
          label: 'PostgreSQL',
          state: dbState,
          detail: dbState === 'OPERATIVO' ? 'Conexión verificada.' : 'Sin conexión con base de datos.',
        },
        {
          id: 'worker',
          label: 'Procesador de avisos',
          state: workerState,
          detail: workerHeartbeat.lastRunAt
            ? 'El procesador registró actividad reciente.'
            : workerDisabled
              ? 'El procesador de avisos está apagado en este entorno.'
              : 'Todavía no hay un latido registrado.',
        },
      ],
      worker: workerHeartbeat,
      queues,
      integrations: [
        {
          id: 'early_access',
          label: 'Acceso anticipado',
          state: (earlyAccess ? 'OPERATIVO' : 'DESHABILITADO') as SystemComponentState,
          detail: earlyAccess
            ? 'El acceso está abierto y no hay cobro productivo.'
            : 'El acceso anticipado está desactivado.',
        },
        {
          id: 'life_slice',
          label: 'Fundación y Semana',
          state: (gate.enabled ? 'OPERATIVO' : 'DESHABILITADO') as SystemComponentState,
          detail: gate.enabled
            ? 'Fundación y Semana están disponibles en este entorno.'
            : 'Fundación y Semana no están disponibles en este entorno.',
        },
        {
          id: 'mail_recovery',
          label: 'Recuperación por correo',
          state: (resendConfigured ? 'OPERATIVO' : 'SIN_CONFIGURAR') as SystemComponentState,
          detail: resendConfigured
            ? 'El envío de recuperación está configurado. Eso no garantiza que el correo llegue.'
            : 'La recuperación por correo no está disponible porque el envío externo no está configurado.',
        },
        {
          id: 'commercial',
          label: 'Catálogo y cobros',
          state: 'DESHABILITADO' as SystemComponentState,
          detail: 'El catálogo es informativo. No hay cobros reales.',
        },
        {
          id: 'notification_channels',
          label: 'Avisos internos',
          state: 'OPERATIVO' as SystemComponentState,
          detail: 'Los avisos se muestran dentro de la aplicación. No hay envío externo.',
        },
      ],
      technical: [
        { label: 'Commit', value: build.commit },
        { label: 'Rama', value: build.branch },
        { label: 'Árbol de trabajo', value: build.dirty ? 'Con cambios relevantes' : 'Sin cambios relevantes' },
        { label: 'Origen de identidad', value: build.source },
        { label: 'Marca de tiempo', value: build.builtAt },
        { label: 'Entorno', value: environment },
        { label: 'Reloj', value: deterministicClock ? 'deterministic' : 'real-santiago' },
        { label: 'Día civil', value: deterministicClock ? process.env.MK_CLOCK_DAY ?? '' : civilDateInSantiago(new Date()) },
        { label: 'Perfil de Fundación y Semana', value: gate.profile },
        { label: 'Motivo de Fundación y Semana', value: gate.reason },
        { label: 'Credencial de correo', value: resendConfigured ? 'presente' : 'ausente' },
        { label: 'Procesador de avisos', value: workerDisabled ? 'apagado' : workerHeartbeat.status },
        { label: 'Último latido', value: workerHeartbeat.lastRunAt ?? 'sin registro' },
        { label: 'Avisos procesados', value: String(workerHeartbeat.processedCount) },
        { label: 'Avisos fallidos del procesador', value: String(workerHeartbeat.failedCount) },
      ],
    };
  }
}
