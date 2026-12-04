import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingService } from './billing.service';
import { BillingCommercialService } from './billing-commercial.service';
import { BillingController } from './billing.controller';
import { AdminBillingController } from './admin-billing.controller';
import { BillingReconcileWorker } from './billing-reconcile.worker';
import { CommercialWriteGuard } from './commercial-write.guard';

@Module({
  imports: [AuthModule],
  controllers: [BillingController, AdminBillingController],
  providers: [BillingService, BillingCommercialService, BillingReconcileWorker, CommercialWriteGuard],
  exports: [BillingService, BillingCommercialService, CommercialWriteGuard],
})
export class BillingModule {}
