// Leagă totul: controllerele, serviciile fiecărui modul, baza de date și limitarea de rată.
//
//   admin/         autentificarea comisiei (token rădăcină sau membru cu rol), membrii, /admin/*
//   elections/     citirile publice (repository), acțiunile comisiei (service), închiderea automată
//   trustees/      token-urile trustees și cheile Yᵢ
//   registration/  înregistrarea prin OCR sau NFC (și re-înregistrarea)
//   auth/          provocarea semnată (în bază) și sesiunea alegătorului
//   ballots/       primirea buletinului pe board, în intervalul scrutinului
//   audited/       buletinele auditate (Benaloh), verificate pe alt dispozitiv după un cod scurt
//   actions/       confirmarea dublă: închiderea, anularea și ștergerea datelor cerute de un membru, aprobate de altul
//   tally/         decriptările parțiale și rezultatul
//   nfc/           Passive Authentication și PKI-ul de test
//   audit/         jurnalul de audit
//   timestamps/    marca de timp RFC 3161 pe registru, la închidere
//   system/        /health

import { Module, type DynamicModule } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { ActionsService } from './actions/actions.service.js'
import { AdminController } from './admin/admin.controller.js'
import { AdminGuard, CommissionGuard } from './admin/admin.guard.js'
import { MembersService } from './admin/members.service.js'
import { AuditService } from './audit/audit.service.js'
import { AuditedBallotsService } from './audited/audited.service.js'
import { AuthController } from './auth/auth.controller.js'
import { AuthService } from './auth/auth.service.js'
import { BallotsService } from './ballots/ballots.service.js'
import { RateLimitStorage, throttlers } from './common/throttle.js'
import { CONFIG, type AppConfig } from './config.js'
import { Database } from './db/database.service.js'
import { AutoCloseService } from './elections/auto-close.service.js'
import { ElectionsController } from './elections/elections.controller.js'
import { ElectionsRepository } from './elections/elections.repository.js'
import { ElectionsService } from './elections/elections.service.js'
import { PassiveAuthService } from './nfc/passive-auth.service.js'
import { RegistrationService } from './registration/registration.service.js'
import { SystemController } from './system/system.controller.js'
import { TallyService } from './tally/tally.service.js'
import { TimestampsService } from './timestamps/timestamps.service.js'
import { TrusteesService } from './trustees/trustees.service.js'

@Module({})
export class AppModule {
  // contoarele stricte ale limitării de rată stau în bază (common/throttle.ts)
  constructor(db: Database, storage: RateLimitStorage) {
    storage.attach(db)
  }

  static forConfig(config: AppConfig): DynamicModule {
    // limita generală (600 pe minut, în memorie) și cea strictă a rutelor @Sensitive() (în PostgreSQL)
    const storage = new RateLimitStorage()
    return {
      module: AppModule,
      imports: [
        ThrottlerModule.forRoot({
          throttlers: throttlers(config.sensitiveLimit),
          skipIf: () => !config.rateLimit,
          storage,
        }),
      ],
      controllers: [ElectionsController, AuthController, AdminController, SystemController],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: RateLimitStorage, useValue: storage },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        Database,
        AuditService,
        AdminGuard,
        CommissionGuard,
        MembersService,
        PassiveAuthService,
        ElectionsRepository,
        TimestampsService,
        ElectionsService,
        AutoCloseService,
        TrusteesService,
        RegistrationService,
        AuthService,
        BallotsService,
        AuditedBallotsService,
        ActionsService,
        TallyService,
      ],
    }
  }
}
