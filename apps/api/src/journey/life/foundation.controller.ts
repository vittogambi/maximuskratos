import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Post,
  Put,
  Request,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../admin/no-store.interceptor';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/jwt-auth.guard';
import { AllowAdminAccess, MemberOnlyGuard } from '../../auth/member-only.guard';
import { LifeError } from './errors';
import { FoundationService } from './foundation.service';
import { lifeSliceEnabled } from './life-slice-gate';
import { LifeSliceGuard } from './life-slice.guard';

const STATUS: Record<string, number> = {
  NOT_IN_PHASE: HttpStatus.NOT_FOUND,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT_REVISION: HttpStatus.CONFLICT,
  COMMAND_MISMATCH: HttpStatus.CONFLICT,
  FOUNDATION_CONFIRMED: HttpStatus.CONFLICT,
  FOUNDATION_REQUIRED: HttpStatus.FORBIDDEN,
  FOUNDATION_INSUFFICIENT: HttpStatus.BAD_REQUEST,
  OVERLOAD_UNACKED: HttpStatus.BAD_REQUEST,
};

function wrap<T>(work: () => Promise<T>): Promise<T> {
  if (!lifeSliceEnabled()) throw new NotFoundException();
  return work().catch((error: unknown) => {
    if (error instanceof LifeError) {
      if (error.code === 'NOT_IN_PHASE' || error.code === 'NOT_FOUND') throw new NotFoundException();
      throw new HttpException(
        { code: error.code, message: error.message, details: error.details ?? null },
        STATUS[error.code] ?? HttpStatus.BAD_REQUEST,
      );
    }
    throw error;
  });
}

@ApiTags('life-foundation')
@Controller('life/foundation')
@UseGuards(LifeSliceGuard, JwtAuthGuard, MemberOnlyGuard)
@UseInterceptors(NoStoreInterceptor)
@ApiBearerAuth()
@SkipThrottle({ auth: true })
export class FoundationController {
  constructor(private readonly foundation: FoundationService) {}

  @Get('access')
  @AllowAdminAccess()
  access(@Request() req: AuthenticatedRequest) {
    return wrap(() => this.foundation.access(req.user.sub));
  }

  @Get()
  read(@Request() req: AuthenticatedRequest) {
    return wrap(() => this.foundation.read(req.user.sub));
  }

  @Put('draft')
  save(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.foundation.save(req.user.sub, {
        expectedRevision: Number(body.expectedRevision),
        payload: body.payload,
      }),
    );
  }

  @Post('confirm')
  confirm(@Request() req: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    return wrap(() =>
      this.foundation.confirm(req.user.sub, {
        commandKey: String(body.commandKey ?? ''),
        expectedRevision: Number(body.expectedRevision),
      }),
    );
  }
}
