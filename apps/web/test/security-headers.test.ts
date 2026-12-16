// Antetele de securitate ale site-ului: aceleași în nginx (apps/web/nginx.conf, containerul web) și în Caddy
// (infra/Caddyfile, proxy-ul cu HTTPS din fața lui), cu directivele care contează prezente.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const nginx = read('../nginx.conf')
const caddy = read('../../../infra/Caddyfile')

/** add_header Nume "valoare" always; */
function nginxHeaders(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of nginx.matchAll(/^\s*add_header\s+([\w-]+)\s+"([^"]*)"\s+always;/gm)) out[m[1]] = m[2]
  return out
}

/** Nume "valoare" din blocurile `header { … }`; CSP-ul site-ului e cel din blocul `handle` final. */
function caddyHeaders(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of caddy.matchAll(/^\s*([A-Z][\w-]+)\s+"([^"]*)"\s*$/gm)) out[m[1]] = m[2]
  return out
}

describe('antetele de securitate ale site-ului', () => {
  const n = nginxHeaders()
  const c = caddyHeaders()

  it('nginx le trimite pe toate, cu directivele cerute', () => {
    for (const h of [
      'Content-Security-Policy',
      'X-Frame-Options',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
      'Cross-Origin-Opener-Policy',
    ]) {
      expect(n[h], h).toBeTruthy()
    }
    const csp = n['Content-Security-Policy']
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'none'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain('unsafe-eval')
    expect(n['X-Frame-Options']).toBe('DENY')
    expect(n['X-Content-Type-Options']).toBe('nosniff')
  })

  it('Caddy trimite aceleași valori (CSP-ul e același, cu API-ul pe același server)', () => {
    for (const [name, value] of Object.entries(n)) {
      const expected = name === 'Content-Security-Policy' ? value.replace(' ${CSP_CONNECT_SRC}', '') : value
      expect(c[name], name).toBe(expected)
    }
  })

  it('pagina nu are scripturi scrise direct în ea (CSP-ul nu le-ar permite)', () => {
    const html = read('../index.html')
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      expect(m[1]).toMatch(/\bsrc=/)
      expect(m[2].trim()).toBe('')
    }
  })
})
