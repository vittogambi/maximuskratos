import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedRequest } from './jwt-auth.guard';
import { ROLES_KEY } from './roles.guard';

/**
 * Database-backed administrative authorization guard.
 *
 * - Never trusts the role embedded in an old JWT.
 * - Denies by default when a route lacks explicit @Roles(...) metadata.
 * - Returns 401 when no valid authenticated subject is present, 403 otherwise.
 */
@Injectable()
export class AdminActorGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actorId = req.user?.sub;
    if (!actorId) throw new UnauthorizedException('Missing access token');

    const allowedRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowedRoles?.length) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { role: true },
    });
    if (!actor?.role || !allowedRoles.includes(actor.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    // Keep request role aligned with live DB state for downstream handlers.
    req.user.role = actor.role;
    return true;
  }
}
