import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BillingModule } from '../billing/billing.module';
import { CommercialWriteGuard } from '../billing/commercial-write.guard';
import { MailModule } from '../mail/mail.module';
import { DiagnosticCatalogService } from './diagnostic-catalog.service';
import { DiagnosticController } from './diagnostic.controller';
import { DiagnosticOpenGuard } from './diagnostic-open.guard';
import { ResponseWriteHook } from './response-write-hook';
import { DiagnosticService } from './diagnostic.service';
import { FoundationAccessGuard } from '../journey/life/foundation.guard';
import { ReengagementService } from './reengagement.service';

@Module({
  imports: [AuthModule, MailModule, BillingModule],
  controllers: [DiagnosticController],
  providers: [
    DiagnosticService,
    ResponseWriteHook,
    DiagnosticOpenGuard,
    FoundationAccessGuard,
    CommercialWriteGuard,
    ReengagementService,
    DiagnosticCatalogService,
  ],
  exports: [DiagnosticService],
})
export class DiagnosticModule {}
