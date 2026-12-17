// „Actualizează aplicația”: versiunea sub minAppVersion de la /health, sau un protocol mai nou decât cel cunoscut.

import { describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Linking } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { appCompatibility, LATEST_APK_URL } from '../src/api'
import { UpdateRequired } from '../src/lib/update-gate'
import { ThemeProvider } from '../src/lib/theme'

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider initialPref="light">{children}</ThemeProvider>
  </SafeAreaProvider>
)

describe('actualizarea aplicației', () => {
  it('„Actualizează aplicația”: motivul, descărcarea ultimului APK și „Verifică din nou”', async () => {
    const check = appCompatibility('1.0.0', { minAppVersion: '1.1.0', protocolVersion: 2 })
    expect(check.ok).toBe(false)
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const retry = jest.fn()
    await render(<UpdateRequired text={check.ok ? '' : check.text} onRetry={retry} />, { wrapper: wrap })
    expect(screen.getByText('Actualizează aplicația')).toBeTruthy()
    expect(screen.getByText(/cel puțin versiunea 1\.1\.0/)).toBeTruthy()
    fireEvent.press(screen.getByText('Descarcă versiunea nouă'))
    expect(open).toHaveBeenCalledWith(LATEST_APK_URL)
    fireEvent.press(screen.getByText('Verifică din nou'))
    expect(retry).toHaveBeenCalled()
    open.mockRestore()
  })
})
