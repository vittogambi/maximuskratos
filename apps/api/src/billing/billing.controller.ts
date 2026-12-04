import { Body, Controller, Get, Headers, Post, Query, Request, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { BillingService } from './billing.service';
import { BillingCommercialService } from './billing-commercial.service';

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly commercial: BillingCommercialService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'Planes activos y período de prueba vigente (público)' })
  getPlans() {
    return this.billing.getPublicPlans();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(NoStoreInterceptor)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  @ApiOperation({ summary: 'Estado comercial, entitlements, pagos y catálogo de la cuenta actual' })
  me(@Request() req: AuthenticatedRequest) {
    return this.commercial.getMyMembership(req.user.sub);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(NoStoreInterceptor)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  checkout(
    @Request() req: AuthenticatedRequest,
    @Body() body: { planCode: string; idempotencyKey: string },
  ) {
    return this.commercial.createCheckoutAttempt(req.user.sub, body);
  }

  @Post('cancel')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(NoStoreInterceptor)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  cancel(@Request() req: AuthenticatedRequest) {
    return this.commercial.cancelMySubscription(req.user.sub);
  }

  @Post('reactivate')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(NoStoreInterceptor)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  reactivate(@Request() req: AuthenticatedRequest) {
    return this.commercial.reactivateMySubscription(req.user.sub);
  }

  @Post('sandbox/simulate')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(NoStoreInterceptor)
  @ApiBearerAuth()
  @SkipThrottle({ auth: true })
  simulate(
    @Request() req: AuthenticatedRequest,
    @Body() body: { action: 'APPROVE' | 'PAYMENT_FAILED' | 'RECOVER' | 'CANCEL' | 'EXPIRE' | 'REFUND' | 'CHARGEBACK' },
  ) {
    return this.commercial.simulateSandboxAction(req.user.sub, body.action);
  }

  @Post('webhooks/mercadopago')
  @SkipThrottle({ auth: true })
  webhook(
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Query() query: Record<string, string | undefined>,
    @Body() body: { id?: string | number; type?: string; data?: { id?: string } },
  ) {
    const queryDataId = query['data.id'] ?? query.data_id ?? '';
    return this.commercial.handleMercadoPagoWebhook({
      remoteEventId: String(body?.id ?? xRequestId ?? ''),
      topic: String(body?.type ?? 'subscription_preapproval'),
      dataId: String(queryDataId),
      xSignature,
      xRequestId,
      payload: body,
    });
  }
}
