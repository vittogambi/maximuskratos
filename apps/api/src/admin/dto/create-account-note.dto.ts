import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAccountNoteDto {
  @ApiProperty({ description: 'Plain-text internal support note (1-2000 chars)' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}
