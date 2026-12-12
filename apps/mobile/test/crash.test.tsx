// Ecranul de eroare: o eroare la randare sau una fatală din afara ei apare pe ecran, cu mesajul, în loc să
// închidă aplicația; „Încearcă din nou” redă aplicația. În dezvoltare rămâne ecranul roșu al React Native.

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useState } from 'react'
import { Text } from 'react-native'
import { CrashScreen, installCrashHandler } from '../src/lib/crash'

type Handler = (error: unknown, fatal?: boolean) => void
const utils = (globalThis as unknown as { ErrorUtils: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } }).ErrorUtils
const original = utils.getGlobalHandler()

let broken = true
function Fragile() {
  if (broken) throw new Error('Font lipsă: Atkinson-Regular')
  return <Text>Scrutine</Text>
}

describe('ecranul de eroare', () => {
  afterEach(() => {
    utils.setGlobalHandler(original)
    jest.restoreAllMocks()
  })

  it('o eroare la randare: mesajul pe ecran, apoi „Încearcă din nou” redă aplicația', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    broken = true
    await render(
      <CrashScreen>
        <Fragile />
      </CrashScreen>,
    )
    expect(screen.getByText('Ceva nu a mers')).toBeTruthy()
    expect(screen.getByText('Error: Font lipsă: Atkinson-Regular')).toBeTruthy()
    broken = false
    await fireEvent.press(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByText('Scrutine')).toBeTruthy()
  })

  it('o eroare fatală din afara randării ajunge pe ecran; cele nefatale merg mai departe, ca înainte', async () => {
    const previous = jest.fn<Handler>()
    utils.setGlobalHandler(previous)
    installCrashHandler(false)
    function Ok() {
      const [n] = useState(1)
      return <Text>Aplicația {n}</Text>
    }
    await render(
      <CrashScreen>
        <Ok />
      </CrashScreen>,
    )
    utils.getGlobalHandler()(new Error('avertisment'), false)
    expect(previous).toHaveBeenCalledTimes(1)
    await act(async () => utils.getGlobalHandler()(new TypeError('x is undefined'), true))
    expect(previous).toHaveBeenCalledTimes(1)
    expect(screen.getByText('TypeError: x is undefined')).toBeTruthy()
  })

  it('în dezvoltare, handler-ul nu se schimbă (rămâne ecranul roșu)', () => {
    const before = utils.getGlobalHandler()
    installCrashHandler(true)
    expect(utils.getGlobalHandler()).toBe(before)
  })
})
