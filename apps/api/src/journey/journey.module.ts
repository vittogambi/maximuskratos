import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { CommercialWriteGuard } from '../billing/commercial-write.guard';
import { DiagnosticOpenGuard } from '../diagnostic/diagnostic-open.guard';
import { JourneyClock, WeekApplyHook } from './journey-clock';
import { AccompanimentController } from './accompaniment/accompaniment.controller';
import { AccompanimentService } from './accompaniment/accompaniment.service';
import { InterventionController } from './intervention/intervention.controller';
import { InterventionService } from './intervention/intervention.service';
import { JourneyController } from './journey.controller';
import { JourneyService } from './journey.service';
import { WeekPlanController } from './week-plan/week-plan.controller';
import { WeekPlanService } from './week-plan/week-plan.service';
import { FoundationController } from './life/foundation.controller';
import { FoundationAccessGuard } from './life/foundation.guard';
import { FoundationService } from './life/foundation.service';
import { CalendarExportService } from './life/calendar-export.service';
import { LifeController } from './life/life.controller';
import { LifeService } from './life/life.service';
import { LifeSliceGuard } from './life/life-slice.guard';

@Module({
  imports: [AuthModule, BillingModule],
  controllers: [JourneyController, AccompanimentController, InterventionController, WeekPlanController, LifeController, FoundationController],
  providers: [JourneyService, AccompanimentService, InterventionService, WeekPlanService, LifeService, CalendarExportService, FoundationService, LifeSliceGuard, FoundationAccessGuard, DiagnosticOpenGuard, CommercialWriteGuard, JourneyClock, WeekApplyHook],
  exports: [JourneyService, FoundationService],
})
export class JourneyModule {}
