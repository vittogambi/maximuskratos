import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../admin/no-store.interceptor';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../auth/member-only.guard';
import { CommercialWriteGuard } from '../billing/commercial-write.guard';
import { DiagnosticOpenGuard } from './diagnostic-open.guard';
import { FoundationAccessGuard } from '../journey/life/foundation.guard';
import { DiagnosticService } from './diagnostic.service';
import { SubmitResponseDto } from './dto/submit-response.dto';

@ApiTags('diagnostic')
@Controller('diagnostic')
@UseGuards(JwtAuthGuard, MemberOnlyGuard, CommercialWriteGuard, FoundationAccessGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
// The 30/min "auth" limit is for credential endpoints; one diagnostic answer costs several
// calls, so it tripped real use. The global default limit still applies.
@SkipThrottle({ auth: true })
export class DiagnosticController {
  constructor(private readonly diagnostic: DiagnosticService) {}

  @Post('restart')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Abandona la sesión activa incompleta y abre otra. No borra una sesión ya cerrada.' })
  restart(@Request() req: AuthenticatedRequest) {
    return this.diagnostic.restart(req.user.sub);
  }

  @Post('start')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Start or resume the diagnostic session' })
  start(@Request() req: AuthenticatedRequest, @Body() body?: { scope?: 'general' }) {
    return this.diagnostic.startOrResume(req.user.sub, { general: body?.scope === 'general' });
  }

  @Post('territory/:territory/start')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Start or resume diagnostic focusing on one territory' })
  startTerritory(@Request() req: AuthenticatedRequest, @Param('territory') territory: string) {
    return this.diagnostic.startOrResumeForTerritory(req.user.sub, territory);
  }

  @Get('question')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Load a single question by sourceRef' })
  question(@Request() req: AuthenticatedRequest, @Query('sourceRef') sourceRef: string) {
    return this.diagnostic.getQuestionBySourceRef(req.user.sub, sourceRef);
  }

  @Get('state')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Get current diagnostic state and next question' })
  state(
    @Request() req: AuthenticatedRequest,
    @Query('at') atQuestionId?: string,
    @Query('after') afterQuestionId?: string,
    @Query('introModule') introModule?: string,
    @Query('module') moduleSlug?: string,
    @Query('territory') territory?: string,
  ) {
    return this.diagnostic.getState(req.user.sub, { atQuestionId, afterQuestionId, introModule, moduleSlug, territory });
  }

  @Post('response')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Submit an answer, receive next step' })
  submitResponse(
    @Request() req: AuthenticatedRequest,
    @Body() dto: SubmitResponseDto,
  ) {
    return this.diagnostic.submitResponse(req.user.sub, dto);
  }

  @Post('welcome-seen')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Mark global diagnostic welcome as seen' })
  welcomeSeen(@Request() req: AuthenticatedRequest) {
    return this.diagnostic.markWelcomeSeen(req.user.sub);
  }

  @Post('outro-seen/:moduleSlug')
  @UseGuards(DiagnosticOpenGuard)
  @ApiOperation({ summary: 'Mark module outro as seen, unlock next module' })
  outroSeen(
    @Request() req: AuthenticatedRequest,
    @Param('moduleSlug') moduleSlug: string,
  ) {
    return this.diagnostic.markOutroSeen(req.user.sub, moduleSlug);
  }

  @Get('progress')
  @ApiOperation({ summary: 'Get lightweight module-level progress for the panel (null if no session)' })
  progress(@Request() req: AuthenticatedRequest) {
    return this.diagnostic.getProgress(req.user.sub);
  }

  @Get('profile')
  @ApiOperation({ summary: 'Get the completed MasterProfile (null if diagnostic not yet complete)' })
  profile(@Request() req: AuthenticatedRequest) {
    return this.diagnostic.getProfile(req.user.sub);
  }

  @Get('responses')
  @ApiOperation({ summary: 'Read-only declared responses grouped by original catalog module' })
  responses(@Request() req: AuthenticatedRequest, @Query('territory') territory?: string) {
    return this.diagnostic.getDeclaredResponses(req.user.sub, territory);
  }
}
