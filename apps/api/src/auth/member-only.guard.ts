import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { isAdminRole } from './admin-roles';
import type { AuthenticatedRequest } from './jwt-auth.guard';

export const ALLOW_ADMIN_ACCESS_KEY = 'allowAdminAccess';
export const AllowAdminAccess = () => SetMetadata(ALLOW_ADMIN_ACCESS_KEY, true);

/**
 * Prevents ADMIN and SUPER_ADMIN accounts from invoking personal member-only endpoints directly.
 * Uses the live DB role so role changes take effect immediately.
 */
@Injectable()
export class MemberOnlyGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowAdmin = this.reflector.getAllAndOverride<boolean>(ALLOW_ADMIN_ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowAdmin) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actorId = req.user?.sub;
    if (!actorId) throw new UnauthorizedException('Missing access token');

    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { role: true },
    });
    if (isAdminRole(actor?.role)) {
      throw new ForbiddenException('Las cuentas administrativas no pueden usar endpoints personales de miembros.');
    }
    return true;
  }
}
