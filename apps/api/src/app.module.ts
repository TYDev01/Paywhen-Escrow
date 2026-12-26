import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { JwtModule } from "@nestjs/jwt";
import { validateEnv } from "./config/env";
import { PrismaModule } from "./prisma/prisma.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { PermissionsGuard } from "./common/guards/permissions.guard";
import { AccountStandingGuard } from "./common/guards/account-standing.guard";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { AgreementsModule } from "./agreements/agreements.module";
import { TransactionsModule } from "./transactions/transactions.module";
import { MessagesModule } from "./messages/messages.module";
import { DisputesModule } from "./disputes/disputes.module";
import { MilestonesModule } from "./milestones/milestones.module";
import { FilesModule } from "./files/files.module";
import { SupportModule } from "./support/support.module";
import { AdminModule } from "./admin/admin.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { WalletModule } from "./wallet/wallet.module";
import { PayModule } from "./pay/pay.module";
import { DeliveryModule } from "./delivery/delivery.module";
import { MailModule } from "./mail/mail.module";
import { PaymentsModule } from "./payments/payments.module";
import { LedgerModule } from "./ledger/ledger.module";
import { HealthModule } from "./health/health.module";
import { SettlementModule } from "./settlement/settlement.module";
import { IdempotencyModule } from "./common/idempotency/idempotency.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    JwtModule.register({ global: true }),
    PrismaModule,
    IdempotencyModule,
    AuthModule,
    UsersModule,
    AgreementsModule,
    TransactionsModule,
    MessagesModule,
    DisputesModule,
    MilestonesModule,
    FilesModule,
    SupportModule,
    AdminModule,
    NotificationsModule,
    WalletModule,
    PayModule,
    DeliveryModule,
    MailModule,
    PaymentsModule,
    LedgerModule,
    HealthModule,
    SettlementModule,
  ],
  providers: [
    // Order matters: authenticate first, then rate-limit, then authorize, then
    // check the account is in good standing for money-moving actions.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: AccountStandingGuard },
  ],
})
export class AppModule {}
