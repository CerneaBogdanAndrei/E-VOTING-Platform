import { ApiError, type ApiClient } from '../contract/index.js'

export interface HttpClientOptions {
  /** Token-ul sesiunii comisiei, citit la fiecare cerere (site-ul îl păstrează după `adminLogin`). */
  getAdminToken?: () => string | null | undefined
  /**
   * Pentru CLI-uri, simulator și teste: token-ul membrului (sau ADMIN_TOKEN). Clientul intră singur (`adminLogin`) la
   * prima cerere a comisiei și din nou când sesiunea expiră (un 401), apoi repetă cererea o dată.
   */
  adminCredential?: string
  /** După câte milisecunde o cerere fără răspuns e abandonată (eroarea are codul TIMEOUT); implicit 30 de secunde. */
  timeoutMs?: number
}

/** Timeout-ul implicit al unei cereri. */
export const DEFAULT_TIMEOUT_MS = 30_000

export function createHttpClient(baseUrl: string, options: HttpClientOptions = {}): ApiClient {
  const root = baseUrl.replace(/\/+$/, '')

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function request<T>(
    method: string,
    path: string,
    { body, contentType = 'application/json', token }: { body?: unknown; contentType?: string; token?: string | null } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['Content-Type'] = contentType
    if (token) headers.Authorization = `Bearer ${token}`
    // timeout explicit: fără el, o cerere fără răspuns (rețea căzută pe drum) ar aștepta oricât
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const failed = () =>
      controller.signal.aborted
        ? new ApiError(0, `Serverul nu a răspuns în ${Math.round(timeoutMs / 1000)} de secunde (${root})`, 'TIMEOUT')
        : new ApiError(0, `Backend-ul nu răspunde (${root})`)
    try {
      let res: Response
      try {
        res = await fetch(root + path, {
          method,
          headers,
          body: body === undefined ? undefined : contentType === 'application/json' ? JSON.stringify(body) : String(body),
          signal: controller.signal,
        })
      } catch {
        throw failed()
      }
      if (!res.ok) {
        let message = res.statusText || `Eroare ${res.status}`
        let code: string | undefined
        try {
          // Format NestJS: { statusCode, message, error }, cu message șir sau listă, și uneori un `code` stabil.
          const data = await res.json()
          if (Array.isArray(data?.message)) message = data.message.join('; ')
          else if (typeof data?.message === 'string') message = data.message
          if (typeof data?.code === 'string') code = data.code
        } catch {
          // răspuns fără JSON (sau timeout la citirea lui)
          if (controller.signal.aborted) throw failed()
        }
        if (res.status === 429) message = 'Prea multe încercări. Așteaptă puțin și încearcă din nou.'
        throw new ApiError(res.status, message, code)
      }
      if (res.status === 204) return undefined as T
      try {
        return (await res.json()) as T
      } catch (err) {
        if (controller.signal.aborted) throw failed()
        throw err
      }
    } finally {
      clearTimeout(timer)
    }
  }

  const e = (id: string) => `/elections/${encodeURIComponent(id)}`
  // sesiunea obținută singur, cu `adminCredential`
  let session: string | null = null
  const login = async () => {
    session = (await request<{ token: string }>('POST', '/admin/login', { body: { token: options.adminCredential } })).token
    return session
  }

  /** O cerere a comisiei, cu token-ul sesiunii; cu `adminCredential`, intrarea (și reintrarea la expirare) e automată. */
  async function adminRequest<T>(method: string, path: string, opts: { body?: unknown; contentType?: string } = {}): Promise<T> {
    if (!options.adminCredential) return request<T>(method, path, { ...opts, token: options.getAdminToken?.() ?? null })
    const token = session ?? (await login())
    try {
      return await request<T>(method, path, { ...opts, token })
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) throw err
      return request<T>(method, path, { ...opts, token: await login() })
    }
  }

  return {
    health: () => request('GET', '/health'),
    listElections: () => request('GET', '/elections'),
    getElection: (id) => request('GET', e(id)),
    getBoard: (id) => request('GET', `${e(id)}/board`),
    getBoardPage: (id, page, size) => request('GET', `${e(id)}/board/page?page=${page}&size=${size}`),
    findBallot: (id, code) => request('GET', `${e(id)}/board/${encodeURIComponent(code.trim().toLowerCase())}`),
    findBallotByCredential: (id, pubkey) => request('GET', `${e(id)}/board/credential/${encodeURIComponent(pubkey.trim().toLowerCase())}`),
    getBoardHead: (id) => request('GET', `${e(id)}/board-head`),
    getRegistrations: (id) => request('GET', `${e(id)}/registrations`),
    getTally: (id) => request('GET', `${e(id)}/tally`),
    getResult: (id) => request('GET', `${e(id)}/result`),
    getAuditBundle: (id) => request('GET', `${e(id)}/audit-bundle`),
    getAuditedBallot: (id, code) => request('GET', `${e(id)}/audited-ballots/${encodeURIComponent(code)}`),

    createElection: (input) => adminRequest('POST', '/elections', { body: input }),
    updateElection: (id, input) => adminRequest('PATCH', e(id), { body: input }),
    deleteElection: (id) => adminRequest('DELETE', e(id)),
    importEligible: (id, csv) => adminRequest('POST', `${e(id)}/eligible`, { body: csv, contentType: 'text/csv' }),
    removeEligible: (id, csv) => adminRequest('POST', `${e(id)}/eligible/remove`, { body: csv, contentType: 'text/csv' }),
    checkElectronicVoters: (id, csv) => adminRequest('POST', `${e(id)}/electronic-voters`, { body: csv, contentType: 'text/csv' }),
    openElection: (id) => adminRequest('POST', `${e(id)}/open`),
    closeElection: (id) => adminRequest('POST', `${e(id)}/close`),
    cancelElection: (id, reason) => adminRequest('POST', `${e(id)}/cancel`, { body: { reason } }),
    purgeIdentityData: (id, confirm) => adminRequest('POST', `${e(id)}/purge`, { body: { confirm } }),
    listActions: (id) => adminRequest('GET', `${e(id)}/actions`),
    requestAction: (id, input) => adminRequest('POST', `${e(id)}/actions`, { body: input }),
    approveAction: (id, actionId) => adminRequest('POST', `${e(id)}/actions/${encodeURIComponent(actionId)}/approve`),
    rejectAction: (id, actionId) => adminRequest('POST', `${e(id)}/actions/${encodeURIComponent(actionId)}/reject`),
    getAuditLog: (id) => adminRequest('GET', `${e(id)}/audit-log`),
    adminLogin: (token) => request('POST', '/admin/login', { body: { token } }),
    adminLogout: async () => {
      await adminRequest('POST', '/admin/logout')
      session = null
    },
    checkAdmin: () => adminRequest('GET', '/admin/check'),
    listMembers: () => adminRequest('GET', '/admin/members'),
    createMember: (input) => adminRequest('POST', '/admin/members', { body: input }),
    revokeMember: (id) => adminRequest('DELETE', `/admin/members/${encodeURIComponent(id)}`),

    commitTrusteeKey: (id, token, input) => request('POST', `${e(id)}/trustees/commit`, { body: input, token }),
    submitTrusteeKey: (id, token, key) => request('POST', `${e(id)}/trustees`, { body: key, token }),
    submitTrusteeDealing: (id, token, dealing) => request('POST', `${e(id)}/trustees/dealing`, { body: dealing, token }),
    confirmTrusteeShares: (id, token, input) => request('POST', `${e(id)}/trustees/confirm`, { body: input, token }),
    submitPartialDecryption: (id, token, partial) => request('POST', `${e(id)}/tally/partial`, { body: partial, token }),

    registerOcr: (id, input) => request('POST', `${e(id)}/register/ocr`, { body: input }),
    requestNfcChallenge: (id) => request('POST', `${e(id)}/register/nfc/challenge`),
    registerNfc: (id, input) => request('POST', `${e(id)}/register/nfc`, { body: input }),
    authChallenge: (id, credentialPubkey) => request('POST', '/auth/challenge', { body: { electionId: id, credentialPubkey } }),
    authVerify: (challengeId, signature) => request('POST', '/auth/verify', { body: { challengeId, signature } }),
    castBallot: (id, ballot, sessionToken) => request('POST', `${e(id)}/ballots`, { body: ballot, token: sessionToken }),
    publishAuditedBallot: (id, input) => request('POST', `${e(id)}/audited-ballots`, { body: input }),
  }
}
