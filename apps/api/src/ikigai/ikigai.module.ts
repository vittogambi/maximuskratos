import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { IkigaiAccessGuard } from './ikigai-access.guard';
import { IkigaiController } from './ikigai.controller';
import { IkigaiService } from './ikigai.service';

@Module({
  imports: [AuthModule],
  controllers: [IkigaiController],
  providers: [IkigaiService, IkigaiAccessGuard],
  exports: [IkigaiService],
})
export class IkigaiModule {}
