import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminActorGuard } from '../auth/admin-actor.guard';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { BillingService } from './billing.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { UpdateBillingSettingsDto } from './dto/update-billing-settings.dto';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminActorGuard)
@ApiBearerAuth()
export class AdminBillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly prisma: PrismaService,
  ) {}

  private requestId(req: AuthenticatedRequest): string {
    const header = req.header('x-request-id');
    return header?.trim() || randomUUID();
  }

  @Get('plans')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Lista todos los planes, activos e inactivos (solo lectura para ADMIN)' })
  listPlans() {
    return this.billing.listAllPlans();
  }

  @Post('plans')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Crea un plan de suscripción (solo SUPER_ADMIN)' })
  async createPlan(@Req() req: AuthenticatedRequest, @Body() dto: CreatePlanDto) {
    const created = await this.billing.createPlan(dto);
    await this.prisma.adminAccessLog.create({
      data: {
        actorId: req.user.sub,
        targetUserId: req.user.sub,
        resource: 'catalog_plan_create',
        resourceId: created.id,
        requestId: this.requestId(req),
        meta: { operation: 'CREATE_PLAN', planCode: created.code },
      },
    });
    return created;
  }

  @Patch('plans/:id')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Actualiza un plan de suscripción (solo SUPER_ADMIN)' })
  async updatePlan(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdatePlanDto,
  ) {
    const updated = await this.billing.updatePlan(id, dto);
    await this.prisma.adminAccessLog.create({
      data: {
        actorId: req.user.sub,
        targetUserId: req.user.sub,
        resource: 'catalog_plan_update',
        resourceId: id,
        requestId: this.requestId(req),
        meta: { operation: 'UPDATE_PLAN', planId: id },
      },
    });
    return updated;
  }

  @Patch('billing-settings')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Actualiza la configuración global de billing (solo SUPER_ADMIN)' })
  async updateSettings(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateBillingSettingsDto,
  ) {
    const updated = await this.billing.updateSettings(dto);
    await this.prisma.adminAccessLog.create({
      data: {
        actorId: req.user.sub,
        targetUserId: req.user.sub,
        resource: 'billing_settings_update',
        resourceId: 'global',
        requestId: this.requestId(req),
        meta: { operation: 'UPDATE_BILLING_SETTINGS', trialDays: dto.trialDays },
      },
    });
    return updated;
  }
}
