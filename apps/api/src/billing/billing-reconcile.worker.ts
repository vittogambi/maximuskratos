import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BillingCommercialService } from './billing-commercial.service';

@Injectable()
export class BillingReconcileWorker {
  constructor(private readonly commercial: BillingCommercialService) {}

  @Cron('*/1 * * * *')
  async tick() {
    if (process.env.MK_WORKER_DISABLED === 'true') return;
    await this.commercial.recoverPendingWebhooks();
  }
}
