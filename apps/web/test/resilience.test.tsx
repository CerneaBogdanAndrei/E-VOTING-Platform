// Pagina „Confidențialitate” (același text ca în aplicație) și ErrorBoundary: o eroare neașteptată la randare arată
// „A apărut o eroare neașteptată” și „Reîncarcă”, nu o pagină albă.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PRIVACY_SECTIONS } from '../src/api'
import { ErrorBoundary } from '../src/components/layout/ErrorBoundary'
import { renderAt } from './render'

function Broken(): never {
  throw new Error('date într-o formă neprevăzută')
}

describe('confidențialitatea și erorile neașteptate', () => {
  it('„Confidențialitate”: pagina are toate secțiunile (pseudonimul, ștergerea), iar subsolul o leagă de fiecare pagină', async () => {
    const { user } = renderAt('/')
    await user.click(await screen.findByRole('link', { name: 'Confidențialitate' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Confidențialitate' })).toBeTruthy()
    for (const section of PRIVACY_SECTIONS) expect(screen.getByRole('heading', { level: 2, name: section.title })).toBeTruthy()
    expect(screen.getByText(/HMAC\(k, scrutin ‖ CNP\)/)).toBeTruthy()
    expect(screen.getByText(/72 de ore după publicarea rezultatului/)).toBeTruthy()
  })

  it('ErrorBoundary: mesajul, eroarea și „Reîncarcă” (care reîncarcă pagina)', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()
    vi.stubGlobal('location', { ...location, reload })
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert').textContent).toContain('A apărut o eroare neașteptată')
    expect(screen.getByText('date într-o formă neprevăzută')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Reîncarcă' }))
    expect(reload).toHaveBeenCalled()
    vi.unstubAllGlobals()
    quiet.mockRestore()
  })
})
