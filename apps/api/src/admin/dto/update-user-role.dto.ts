import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/**
 * Ordinary role management only promotes USER -> ADMIN or demotes ADMIN -> USER.
 * Assigning SUPER_ADMIN is never permitted through this endpoint.
 */
export class UpdateUserRoleDto {
  @ApiProperty({ enum: ['USER', 'ADMIN'] })
  @IsIn(['USER', 'ADMIN'])
  role!: 'USER' | 'ADMIN';
}
