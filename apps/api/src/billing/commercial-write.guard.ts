import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { readBillingConfiguration } from './billing-flags';
import { resolveCommercialEntitlement } from './entitlements';

/**
 * Member product writes. Account, billing, notifications, privacy and reads stay open.
 * IKIGAI sessions are not member records: they have their own token and no user id.
 */
@Injectable()
export class CommercialWriteGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ method?: string; user?: { sub?: string } }>();
    const method = req.method ?? 'GET';
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
    const userId = req.user?.sub;
    if (!userId) return true;
    const config = readBillingConfiguration();
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    const entitlement = resolveCommercialEntitlement({
      billingEnabled: config.billingEnabled,
      earlyAccess: config.earlyAccess,
      commercialDecisionApproved: config.commercialDecisionApproved,
      nowIso: new Date().toISOString(),
      subscription: sub
        ? {
            status: sub.status,
            trialEnd: sub.trialEnd?.toISOString() ?? null,
            currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            lastPaymentStatus: sub.lastPaymentStatus,
          }
        : null,
    });
    if (!entitlement.canWritePlansAndRecords) {
      throw new ForbiddenException('Tu membresía no permite cambiar planes ni registros. Tu historia y tu cuenta siguen disponibles.');
    }
    return true;
  }
}
