import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isAdminRole } from '../../auth/admin-roles';
import type { AuthenticatedRequest } from '../../auth/jwt-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { lifeLabEnabled, lifeSliceEnabled } from './life-slice-gate';

export const SKIP_FOUNDATION_KEY = 'skipFoundation';
export const SkipFoundation = () => SetMetadata(SKIP_FOUNDATION_KEY, true);

@Injectable()
export class FoundationAccessGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!lifeSliceEnabled()) return true;
    if (lifeLabEnabled()) return true;
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_FOUNDATION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = req.user?.sub;
    if (!userId) throw new UnauthorizedException('Missing access token');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (isAdminRole(user?.role)) return true;
    const foundation = await this.prisma.lifeFoundation.findUnique({ where: { userId } });
    if (foundation) return true;
    throw new ForbiddenException({
      code: 'FOUNDATION_REQUIRED',
      message: 'Completa la fundación de tu semana para entrar.',
    });
  }
}
