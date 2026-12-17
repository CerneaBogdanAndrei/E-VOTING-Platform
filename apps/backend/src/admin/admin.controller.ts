import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, UseGuards } from '@nestjs/common'
import type { AdminCheck, AdminIdentity, AdminSession } from '@evoting/api'
import { Sensitive } from '../common/throttle.js'
import { obj } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Admin, AdminGuard, AdminSessionHash, CommissionGuard } from './admin.guard.js'
import { MembersService } from './members.service.js'

/** Rutele comisiei care nu țin de un scrutin anume: intrarea și ieșirea, cine sunt și membrii. */
@Controller('admin')
export class AdminController {
  constructor(
    private readonly members: MembersService,
    private readonly guard: AdminGuard,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Intrarea: token-ul membrului (sau ADMIN_TOKEN) pentru o sesiune; încercările greșite sunt limitate. */
  @Post('login')
  @HttpCode(200)
  @Sensitive()
  async login(@Body() body: unknown): Promise<AdminSession> {
    const token = obj(body, 'intrarea').token
    const admin = await this.guard.identify(typeof token === 'string' ? token : null)
    return this.members.openSession(admin)
  }

  /** Ieșirea: sesiunea curentă nu mai e acceptată. */
  @Post('logout')
  @HttpCode(204)
  @UseGuards(AdminGuard)
  async logout(@AdminSessionHash() hash: string, @Admin() admin: AdminIdentity) {
    await this.members.closeSession(hash, admin)
  }

  /** Panoul comisiei verifică sesiunea înainte să afișeze acțiunile; află și dacă serverul cere confirmarea dublă. */
  @Get('check')
  @UseGuards(AdminGuard)
  async check(@Admin() admin: AdminIdentity, @AdminSessionHash() hash: string): Promise<AdminCheck> {
    return { ...admin, dualControl: this.config.dualControl, sessionExpiresAt: await this.members.sessionExpiry(hash) }
  }

  @Get('members')
  @UseGuards(AdminGuard)
  list() {
    return this.members.list()
  }

  @Post('members')
  @Sensitive()
  @UseGuards(CommissionGuard)
  create(@Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.members.create(body, admin)
  }

  @Delete('members/:id')
  @HttpCode(204)
  @UseGuards(CommissionGuard)
  async revoke(@Param('id') id: string, @Admin() admin: AdminIdentity) {
    await this.members.revoke(id, admin)
  }
}
