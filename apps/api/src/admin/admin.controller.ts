import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.guard';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { AdminActorGuard } from '../auth/admin-actor.guard';
import { AdminService } from './admin.service';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { NoStoreInterceptor } from './no-store.interceptor';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminActorGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  private requestId(req: AuthenticatedRequest): string {
    const header = req.header('x-request-id');
    return header?.trim() || randomUUID();
  }

  @Get('users')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'List users with subscription and onboarding state' })
  listUsers() {
    return this.admin.listUsers();
  }

  @Get('leads')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'List captured leads (format=csv for export)' })
  async listLeads(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (format === 'csv') {
      const { csv } = await this.admin.exportLeadsCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="leads.csv"',
      );
      res.send(csv);
      return;
    }
    return this.admin.listLeads();
  }

  @Get('stats')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Dashboard stats for operational overview' })
  stats() {
    return this.admin.stats();
  }

  @Get('operators')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'List ADMIN and SUPER_ADMIN operator accounts (SUPER_ADMIN only)' })
  listOperators() {
    return this.admin.listOperators();
  }

  @Patch('users/:userId/role')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Promote USER to ADMIN or demote ADMIN to USER (SUPER_ADMIN only)' })
  updateUserRole(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.admin.updateUserRole(req.user.sub, userId, dto.role, this.requestId(req));
  }
}
