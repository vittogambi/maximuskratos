import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { CommercialWriteGuard } from '../billing/commercial-write.guard';
import { DiagnosticOpenGuard } from '../diagnostic/diagnostic-open.guard';
import { JourneyClock, WeekApplyHook } from './journey-clock';
import { AccompanimentController } from './accompaniment.controller';
import { AccompanimentService } from './accompaniment.service';
import { InterventionController } from './intervention.controller';
import { InterventionService } from './intervention.service';
import { JourneyController } from './journey.controller';
import { JourneyService } from './journey.service';
import { WeekPlanController } from './week-plan.controller';
import { WeekPlanService } from './week-plan.service';

@Module({
  imports: [AuthModule, BillingModule],
  controllers: [JourneyController, AccompanimentController, InterventionController, WeekPlanController],
  providers: [JourneyService, AccompanimentService, InterventionService, WeekPlanService, DiagnosticOpenGuard, CommercialWriteGuard, JourneyClock, WeekApplyHook],
  exports: [JourneyService],
})
export class JourneyModule {}
