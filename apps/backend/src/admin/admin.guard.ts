// Autentificarea comisiei. ADMIN_TOKEN e „rădăcina” (rol comisie). Membrii creați de comisie au token propriu,
// păstrat doar ca SHA-256, și un rol: `comisie` (orice) sau `observator` (doar citire). Token-urile acestea se dau
// doar la intrare (POST /admin/login); rutele comisiei primesc un token de sesiune, care expiră după o perioadă fără
// activitate și cel mult după 12 ore, și se invalidează la ieșire sau la revocarea membrului (commission_sessions).
// Identitatea ajunge în jurnalul de audit ca actor.

import { CanActivate, ForbiddenException, Inject, Injectable, UnauthorizedException, createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { AdminIdentity } from '@evoting/api'
import { bearer, safeEqual, sha256 } from '../common/security.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database } from '../db/database.service.js'

export const ROOT_ADMIN: AdminIdentity = { id: 'root', name: 'Administrator', role: 'comisie' }

/** Actorul din jurnalul de audit pentru o acțiune a comisiei. */
export const adminActor = (admin: AdminIdentity) => `comisie:${admin.name}`

interface AdminRequest {
  headers: Record<string, string | undefined>
  admin?: AdminIdentity
  /** SHA-256 al token-ului de sesiune folosit (pentru ieșire). */
  adminSession?: string
}

/** Prefixul token-urilor de sesiune: le deosebește de token-urile membrilor, care nu mai sunt primite pe rute. */
export const SESSION_PREFIX = 'cs_'
/** Durata maximă a unei sesiuni, oricât de activă. */
export const SESSION_MAX_HOURS = 12

/** Orice membru al comisiei (inclusiv observatorii): rutele de citire. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>()
    const token = bearer(req.headers.authorization)
    req.admin = await this.session(token)
    req.adminSession = sha256(token!)
    return true
  }

  /** Token-ul unui membru (sau ADMIN_TOKEN), doar la intrare. */
  async identify(token: string | null): Promise<AdminIdentity> {
    if (!token) throw new UnauthorizedException('Token de comisie lipsă sau greșit')
    if (safeEqual(token, this.config.adminToken)) return ROOT_ADMIN
    const { rows } = await this.db.query<AdminIdentity>('SELECT id, name, role FROM commission_members WHERE token_hash = $1 AND revoked_at IS NULL', [
      sha256(token),
    ])
    if (!rows[0]) throw new UnauthorizedException('Token de comisie lipsă sau greșit')
    return rows[0]
  }

  /**
   * Sesiunea: validă dacă nu a expirat, nu a fost închisă și membrul nu a fost revocat; fiecare cerere o prelungește
   * cu ADMIN_SESSION_MINUTES, dar nu peste 12 ore de la intrare. Un token de membru trimis direct e refuzat.
   */
  async session(token: string | null): Promise<AdminIdentity> {
    if (!token?.startsWith(SESSION_PREFIX)) throw new UnauthorizedException('Sesiunea comisiei lipsește sau a expirat: intră din nou cu token-ul tău')
    const { rows } = await this.db.query<AdminIdentity & { member_id: string }>(
      `UPDATE commission_sessions s
          SET expires_at = least(now() + make_interval(mins => $2), s.created_at + make_interval(hours => $3))
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND s.created_at > now() - make_interval(hours => $3)
          AND (s.member_id = 'root' OR EXISTS (SELECT 1 FROM commission_members m WHERE m.id = s.member_id AND m.revoked_at IS NULL))
        RETURNING s.member_id AS id, s.name, s.role`,
      [sha256(token), this.config.adminSessionMinutes, SESSION_MAX_HOURS],
    )
    if (!rows[0]) throw new UnauthorizedException('Sesiunea comisiei lipsește sau a expirat: intră din nou cu token-ul tău')
    return { id: rows[0].id, name: rows[0].name, role: rows[0].role }
  }
}

/** Doar rolul `comisie`: rutele care schimbă ceva. */
@Injectable()
export class CommissionGuard implements CanActivate {
  constructor(private readonly admin: AdminGuard) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.admin.canActivate(context)
    const req = context.switchToHttp().getRequest<AdminRequest>()
    if (req.admin?.role !== 'comisie') throw new ForbiddenException('Doar membrii comisiei pot face această acțiune; observatorii doar citesc')
    return true
  }
}

/** Parametru de controller: SHA-256 al token-ului de sesiune al cererii (pentru ieșire). */
export const AdminSessionHash = createParamDecorator((_data: unknown, ctx: ExecutionContext): string | undefined => {
  return ctx.switchToHttp().getRequest<AdminRequest>().adminSession
})

/** Parametru de controller: identitatea pusă de AdminGuard pe cerere. */
export const Admin = createParamDecorator((_data: unknown, ctx: ExecutionContext): AdminIdentity => {
  return ctx.switchToHttp().getRequest<AdminRequest>().admin ?? ROOT_ADMIN
})
