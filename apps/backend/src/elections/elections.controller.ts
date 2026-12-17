// Rutele /elections: citirile publice, acțiunile comisiei, trustees și alegătorul.
// Controller-ul doar leagă rutele de servicii și pune protecțiile (token, rol, limită de rată).

import { Body, ConflictException, Controller, Delete, Get, Headers, HttpCode, Inject, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common'
import type { AdminIdentity } from '@evoting/api'
import { ActionsService } from '../actions/actions.service.js'
import { Admin, AdminGuard, CommissionGuard, adminActor } from '../admin/admin.guard.js'
import { CONFIG, type AppConfig } from '../config.js'
import { AuditService } from '../audit/audit.service.js'
import { AuditedBallotsService } from '../audited/audited.service.js'
import { BallotsService } from '../ballots/ballots.service.js'
import { bearer } from '../common/security.js'
import { Sensitive } from '../common/throttle.js'
import { RegistrationService } from '../registration/registration.service.js'
import { TallyService } from '../tally/tally.service.js'
import { TrusteesService } from '../trustees/trustees.service.js'
import { ElectionsRepository } from './elections.repository.js'
import { ElectionsService } from './elections.service.js'

/** Ce folosește fluxul NDJSON din răspunsul Express (fără dependența de tipurile lui Express). */
interface StreamResponse {
  setHeader(name: string, value: string): void
  write(chunk: string): boolean
  once(event: 'drain', listener: () => void): void
  end(): void
  destroy(error?: Error): void
}

const MAX_PAGE_SIZE = 500

@Controller('elections')
export class ElectionsController {
  constructor(
    private readonly elections: ElectionsRepository,
    private readonly commission: ElectionsService,
    private readonly trustees: TrusteesService,
    private readonly registration: RegistrationService,
    private readonly ballots: BallotsService,
    private readonly tally: TallyService,
    private readonly audit: AuditService,
    private readonly audited: AuditedBallotsService,
    private readonly actions: ActionsService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Cu confirmarea dublă pornită, acțiunile ireversibile se cer și se aprobă (rutele /actions), nu se fac direct. */
  private direct() {
    if (this.config.dualControl) {
      throw new ConflictException('Acțiunea cere confirmarea unui al doilea membru al comisiei: cere-o din panou, iar alt membru o aprobă')
    }
  }

  // ───────────── public ─────────────

  @Get()
  list() {
    return this.elections.list()
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.elections.get(id)
  }

  @Get(':id/board')
  board(@Param('id') id: string) {
    return this.elections.board(id)
  }

  /** Declarată înaintea rutei `:id/board/:hash`, ca „page” să nu fie luat drept cod de urmărire. */
  @Get(':id/board/page')
  boardPage(@Param('id') id: string, @Query('page') page?: string, @Query('size') size?: string) {
    const p = Math.max(1, Math.floor(Number(page) || 1))
    const s = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(size) || 100)))
    return this.elections.boardPage(id, p, s)
  }

  @Get(':id/board/:hash')
  findBallot(@Param('id') id: string, @Param('hash') hash: string) {
    return this.elections.findBallot(id, hash)
  }

  /** Intrarea unui credential: chitanța recuperată când răspunsul la vot s-a pierdut. */
  @Get(':id/board/credential/:pubkey')
  findBallotByCredential(@Param('id') id: string, @Param('pubkey') pubkey: string) {
    return this.elections.findByCredential(id, pubkey)
  }

  @Get(':id/board-head')
  head(@Param('id') id: string) {
    return this.elections.head(id)
  }

  @Get(':id/registrations')
  registrations(@Param('id') id: string) {
    return this.elections.registrations(id)
  }

  @Get(':id/tally')
  getTally(@Param('id') id: string) {
    return this.elections.tally(id)
  }

  @Get(':id/result')
  result(@Param('id') id: string) {
    return this.elections.result(id)
  }

  /** Același pachet, în flux (NDJSON): prima linie antetul, apoi câte o linie per buletin. Pentru board-uri mari. */
  @Get(':id/audit-bundle/stream')
  async auditBundleStream(@Param('id') id: string, @Res() res: StreamResponse) {
    await this.elections.exists(id)
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    try {
      await this.elections.streamAuditBundle(id, (line) => new Promise<void>((resolve) => (res.write(`${line}\n`) ? resolve() : res.once('drain', resolve))))
      res.end()
    } catch (err) {
      // antetele au plecat deja: conexiunea se închide, iar clientul vede un pachet incomplet, nu unul greșit
      res.destroy(err instanceof Error ? err : new Error(String(err)))
    }
  }

  @Get(':id/audit-bundle')
  auditBundle(@Param('id') id: string) {
    return this.elections.auditBundle(id)
  }

  // ───────────── comisia ─────────────

  @Post()
  @UseGuards(CommissionGuard)
  create(@Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.commission.create(body, admin)
  }

  @Patch(':id')
  @UseGuards(CommissionGuard)
  update(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.commission.update(id, body, admin)
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(CommissionGuard)
  async remove(@Param('id') id: string, @Admin() admin: AdminIdentity) {
    await this.commission.remove(id, admin)
  }

  @Post(':id/eligible')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  importEligible(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.commission.importEligible(id, body, admin)
  }

  /** Scoaterea unor CNP-uri din listă; tot CSV, ca la import. */
  @Post(':id/eligible/remove')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  removeEligible(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.commission.removeEligible(id, body, admin)
  }

  /**
   * Cine a votat electronic, dintr-un CSV cu CNP-uri (lista de la secție): doar după închidere, doar rolul `comisie`,
   * pentru că spune despre persoane dacă au votat (niciodată cu cine).
   */
  @Post(':id/electronic-voters')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  electronicVoters(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.commission.electronicVoters(id, body, admin)
  }

  @Post(':id/open')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  open(@Param('id') id: string, @Admin() admin: AdminIdentity) {
    return this.commission.open(id, admin)
  }

  @Post(':id/close')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  close(@Param('id') id: string, @Admin() admin: AdminIdentity) {
    this.direct()
    return this.commission.close(id, adminActor(admin))
  }

  /** GDPR: ștergerea datelor de identitate după perioada de contestații; corpul { confirm: ID-ul scrutinului }. */
  @Post(':id/purge')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  purge(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    this.direct()
    return this.commission.purge(id, body, admin)
  }

  // ───────────── confirmarea dublă ─────────────

  @Get(':id/actions')
  @UseGuards(AdminGuard)
  listActions(@Param('id') id: string) {
    return this.actions.list(id)
  }

  /** { action: 'close' | 'cancel' | 'purge', reason?, confirm? }: cererea unui membru. */
  @Post(':id/actions')
  @UseGuards(CommissionGuard)
  requestAction(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    return this.actions.request(id, body, admin)
  }

  /** Aprobarea, de alt membru decât cel care a cerut: acțiunea se execută. */
  @Post(':id/actions/:actionId/approve')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  approveAction(@Param('id') id: string, @Param('actionId') actionId: string, @Admin() admin: AdminIdentity) {
    return this.actions.approve(id, actionId, admin)
  }

  @Post(':id/actions/:actionId/reject')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  rejectAction(@Param('id') id: string, @Param('actionId') actionId: string, @Admin() admin: AdminIdentity) {
    return this.actions.reject(id, actionId, admin)
  }

  /** Anularea, cu motivul în corp: { reason }. */
  @Post(':id/cancel')
  @HttpCode(200)
  @UseGuards(CommissionGuard)
  cancel(@Param('id') id: string, @Body() body: unknown, @Admin() admin: AdminIdentity) {
    this.direct()
    return this.commission.cancel(id, body, admin)
  }

  @Get(':id/audit-log')
  @UseGuards(AdminGuard)
  auditLog(@Param('id') id: string) {
    return this.audit.list(id)
  }

  // ───────────── trustees ─────────────

  /** Protocolul 2: angajamentul cheii, înaintea cheii. */
  @Post(':id/trustees/commit')
  @HttpCode(200)
  @Sensitive()
  commitTrusteeKey(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.trustees.commitKey(id, bearer(auth), body)
  }

  @Post(':id/trustees')
  @HttpCode(200)
  @Sensitive()
  submitTrusteeKey(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.trustees.submitKey(id, bearer(auth), body)
  }

  /** t-din-n, runda a doua: angajamentele și părțile criptate. */
  @Post(':id/trustees/dealing')
  @HttpCode(200)
  @Sensitive()
  submitTrusteeDealing(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.trustees.submitDealing(id, bearer(auth), body)
  }

  /** t-din-n, runda a treia: { ok: true } sau { complaint }. */
  @Post(':id/trustees/confirm')
  @HttpCode(200)
  @Sensitive()
  confirmTrusteeShares(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.trustees.confirmShares(id, bearer(auth), body)
  }

  @Post(':id/tally/partial')
  @HttpCode(200)
  @Sensitive()
  submitPartial(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.tally.submitPartial(id, bearer(auth), body)
  }

  // ───────────── alegătorul ─────────────

  @Post(':id/register/ocr')
  @Sensitive()
  registerOcr(@Param('id') id: string, @Body() body: unknown) {
    return this.registration.registerOcr(id, body)
  }

  /** Provocarea pentru Active Authentication: 8 octeți, de unică folosință, valabili 5 minute. */
  @Post(':id/register/nfc/challenge')
  @Sensitive()
  nfcChallenge(@Param('id') id: string) {
    return this.registration.nfcChallenge(id)
  }

  @Post(':id/register/nfc')
  @Sensitive()
  registerNfc(@Param('id') id: string, @Body() body: unknown) {
    return this.registration.registerNfc(id, body)
  }

  /** Benaloh: buletinul auditat, cu r-urile, publicat sub un cod scurt (pentru verificarea pe alt dispozitiv). */
  @Post(':id/audited-ballots')
  @Sensitive()
  publishAuditedBallot(@Param('id') id: string, @Body() body: unknown) {
    return this.audited.publish(id, body)
  }

  @Get(':id/audited-ballots/:code')
  auditedBallot(@Param('id') id: string, @Param('code') code: string) {
    return this.audited.get(id, code)
  }

  @Post(':id/ballots')
  castBallot(@Param('id') id: string, @Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    return this.ballots.cast(id, bearer(auth), body)
  }
}
