import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../admin/no-store.interceptor';
import type { JwtPayload } from '../auth/auth.service';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { MemberOnlyGuard } from '../auth/member-only.guard';
import { IkigaiAccessGuard } from './ikigai-access.guard';
import { CreateIkigaiSessionDto, NextExperimentDto, PatchIkigaiDraftDto, SessionWriteDto } from './ikigai.dto';
import { IkigaiService } from './ikigai.service';

type AuthedIkigaiRequest = {
  ikigai: { session: Parameters<IkigaiService['getSession']>[0] };
};

@ApiTags('ikigai')
@Controller('ikigai')
export class IkigaiController {
  constructor(
    private readonly ikigai: IkigaiService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private async optionalBearerUserId(authorization?: string): Promise<string | null> {
    if (!authorization?.startsWith('Bearer ')) return null;
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(authorization.slice(7), {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
      return typeof payload?.sub === 'string' ? payload.sub : null;
    } catch {
      return null;
    }
  }

  @Get('definition')
  getDefinition() {
    return this.ikigai.getPublicDefinition();
  }

  @Get('sessions')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, MemberOnlyGuard)
  @UseInterceptors(NoStoreInterceptor)
  listMine(@Req() req: AuthenticatedRequest, @Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 20;
    const bounded = Number.isFinite(parsed) ? Math.max(1, Math.min(50, Math.floor(parsed))) : 20;
    return this.ikigai.listMemberSessions(req.user.sub, bounded);
  }

  @Post('sessions')
  @UseInterceptors(NoStoreInterceptor)
  @Throttle({ auth: { limit: 30, ttl: 60_000 } })
  async create(@Body() dto: CreateIkigaiSessionDto, @Headers('authorization') authorization?: string) {
    const ownerUserId = await this.optionalBearerUserId(authorization);
    return this.ikigai.createSession(dto, ownerUserId);
  }

  @Post('sessions/:id/claim')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, MemberOnlyGuard)
  @UseInterceptors(NoStoreInterceptor)
  claim(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Headers('x-ikigai-token') token?: string,
  ) {
    return this.ikigai.claimSession(req.user.sub, id, token);
  }

  @Get('sessions/:id')
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  get(@Req() req: AuthedIkigaiRequest) {
    return this.ikigai.getSession(req.ikigai.session);
  }

  @Patch('sessions/:id/draft')
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  patch(@Req() req: AuthedIkigaiRequest, @Body() dto: PatchIkigaiDraftDto) {
    return this.ikigai.patchDraft(req.ikigai.session, dto);
  }

  @Post('sessions/:id/complete')
  @HttpCode(200)
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  complete(@Req() req: AuthedIkigaiRequest, @Body() dto: SessionWriteDto) {
    return this.ikigai.complete(req.ikigai.session, dto);
  }

  @Get('sessions/:id/result')
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  result(@Req() req: AuthedIkigaiRequest) {
    return this.ikigai.getResult(req.ikigai.session);
  }

  @Post('sessions/:id/reopen')
  @HttpCode(200)
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  reopen(@Req() req: AuthedIkigaiRequest, @Body() dto: SessionWriteDto) {
    return this.ikigai.reopen(req.ikigai.session, dto);
  }

  @Put('sessions/:id/next-experiment')
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  nextExperiment(@Req() req: AuthedIkigaiRequest, @Body() dto: NextExperimentDto) {
    return this.ikigai.saveNextExperiment(req.ikigai.session, dto);
  }

  @Patch('sessions/:id/next-experiment')
  @UseGuards(IkigaiAccessGuard)
  @UseInterceptors(NoStoreInterceptor)
  nextExperimentPatch(@Req() req: AuthedIkigaiRequest, @Body() dto: NextExperimentDto) {
    return this.ikigai.saveNextExperiment(req.ikigai.session, dto);
  }
}
