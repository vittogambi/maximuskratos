import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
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
import { AdminMemberSupportService } from './admin-member-support.service';
import { AdminService } from './admin.service';
import { AdminSystemService } from './admin-system.service';
import { BetaInvitationService } from '../auth/beta-invitation.service';
import { CreateAccountNoteDto } from './dto/create-account-note.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';
import { NoStoreInterceptor } from './no-store.interceptor';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminActorGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly support: AdminMemberSupportService,
    private readonly system: AdminSystemService,
    private readonly invitations: BetaInvitationService,
  ) {}

  private requestId(req: AuthenticatedRequest): string {
    const header = req.header('x-request-id');
    return header?.trim() || randomUUID();
  }

  @Get('users')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Server-paginated, filterable member list' })
  listUsers(
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('foundation') foundation?: string,
    @Query('plans') plans?: string,
    @Query('scope') scope?: string,
    @Query('sort') sort?: string,
    @Query('dir') dir?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.admin.listUsersPaginated({ q, role, foundation, plans, scope, sort, dir, page, pageSize });
  }

  @Get('leads')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Server-paginated contacts list (format=csv respects active filters)' })
  async listLeads(
    @Query('format') format: string | undefined,
    @Query('q') q: string | undefined,
    @Query('source') source: string | undefined,
    @Query('sort') sort: string | undefined,
    @Query('dir') dir: string | undefined,
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (format === 'csv') {
      const { csv } = await this.admin.exportLeadsCsv({ q, source, sort, dir });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="contactos.csv"');
      res.send(csv);
      return;
    }
    return this.admin.listLeadsPaginated({ q, source, sort, dir, page, pageSize });
  }

  @Get('stats')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Verifiable operational indicators for USER members' })
  stats() {
    return this.admin.stats();
  }

  @Get('users/:userId/overview')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Read-only operational overview of a member account' })
  memberOverview(@Req() req: AuthenticatedRequest, @Param('userId') userId: string) {
    return this.support.overview(req.user.sub, userId, this.requestId(req));
  }

  @Get('users/:userId/life')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Read-only projection of Foundation, routine, and selected week' })
  memberLife(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.support.life(req.user.sub, userId, weekStart, this.requestId(req));
  }

  @Get('users/:userId/plans')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Read-only projection of member personal plans and week reviews' })
  memberPlans(@Req() req: AuthenticatedRequest, @Param('userId') userId: string) {
    return this.support.plans(req.user.sub, userId, this.requestId(req));
  }

  @Get('users/:userId/timeline')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Chronological persisted milestones of a member account' })
  memberTimeline(@Req() req: AuthenticatedRequest, @Param('userId') userId: string) {
    return this.support.timeline(req.user.sub, userId, this.requestId(req));
  }

  @Get('users/:userId/notes')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'List paginated internal support notes for a member account' })
  listNotes(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.support.listNotes(req.user.sub, userId, page, pageSize, this.requestId(req));
  }

  @Post('users/:userId/notes')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Create an internal plain-text support note (atomic audit)' })
  createNote(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() dto: CreateAccountNoteDto,
  ) {
    return this.support.createNote(req.user.sub, userId, dto.body, this.requestId(req));
  }

  @Post('users/:userId/password-reset')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Trigger password recovery email for a USER member (honest provider status)' })
  requestPasswordReset(@Req() req: AuthenticatedRequest, @Param('userId') userId: string) {
    return this.support.requestPasswordReset(
      req.user.sub,
      userId,
      req.header('origin'),
      this.requestId(req),
    );
  }

  @Get('operators')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'List ADMIN and SUPER_ADMIN operator accounts (SUPER_ADMIN only)' })
  listOperators(@Query('q') q?: string, @Query('role') role?: string) {
    return this.admin.listOperators({ q, role });
  }

  @Get('operators/candidates')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Paginated search of existing USER accounts for ADMIN promotion (SUPER_ADMIN only)' })
  listOperatorCandidates(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.admin.listOperatorCandidates({ q, page, pageSize });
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

  @Get('audit-logs')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Filterable, paginated administrative audit trail (SUPER_ADMIN only)' })
  listAuditLogs(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('actor') actor?: string,
    @Query('target') target?: string,
    @Query('resource') resource?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.system.listAuditLogs({ from, to, actor, target, resource, page, pageSize });
  }

  @Get('beta-invitations')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'List private-beta invitations (SUPER_ADMIN only)' })
  listBetaInvitations(
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.invitations.list({ q, status, page, pageSize });
  }

  @Post('beta-invitations')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Authorize an email for private-beta registration (SUPER_ADMIN only)' })
  authorizeBetaInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: { email?: string },
  ) {
    return this.invitations.authorize(req.user.sub, body.email ?? '', this.requestId(req), req.header('origin'));
  }

  @Post('beta-invitations/:id/revoke')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Revoke a pending private-beta invitation (SUPER_ADMIN only)' })
  revokeBetaInvitation(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.invitations.revoke(req.user.sub, id, this.requestId(req));
  }

  @Post('beta-invitations/:id/reissue')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Reissue a private-beta invitation (SUPER_ADMIN only)' })
  reissueBetaInvitation(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.invitations.reissue(req.user.sub, id, this.requestId(req), req.header('origin'));
  }

  @Get('system')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Read-only system health, workers, version, and operational flags (SUPER_ADMIN only)' })
  systemHealth() {
    return this.system.systemHealth();
  }
}
