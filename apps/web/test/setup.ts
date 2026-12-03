// Pregătirea comună: DOM-ul și stocarea golite după fiecare test; așteptări mai lungi, pentru că
// serverul integrat face criptografie reală (scrutinele de demonstrație se generează la prima cerere).
// Fiecare test pornește intrat în panoul comisiei (ca după „Intră în demonstrație”); testul intrării îl scoate.

import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

configure({ asyncUtilTimeout: 20_000 })

beforeEach(() => {
  sessionStorage.setItem('evoting.adminToken', 'demonstratie')
})

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
