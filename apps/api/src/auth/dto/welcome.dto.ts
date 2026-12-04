import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { WELCOME_INTENTS, WELCOME_PATCH_STATUSES, WELCOME_VERSION } from '../welcome-state';

export class UpdateWelcomeDto {
  @ApiProperty({ example: WELCOME_VERSION })
  @IsIn([WELCOME_VERSION])
  version!: typeof WELCOME_VERSION;

  @ApiProperty({ enum: WELCOME_PATCH_STATUSES })
  @IsIn(WELCOME_PATCH_STATUSES)
  status!: (typeof WELCOME_PATCH_STATUSES)[number];

  @ApiProperty({ minimum: 1, maximum: 4 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  scene!: number;

  @ApiProperty({ nullable: true })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsIn([...WELCOME_INTENTS])
  intent!: (typeof WELCOME_INTENTS)[number] | null;

  @ApiProperty({ nullable: true })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsISO8601()
  baseUpdatedAt!: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmIntent?: boolean;
}
