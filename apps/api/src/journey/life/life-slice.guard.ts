import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { lifeSliceEnabled } from './life-slice-gate';

@Injectable()
export class LifeSliceGuard implements CanActivate {
  canActivate(): boolean {
    if (!lifeSliceEnabled()) throw new NotFoundException();
    return true;
  }
}
