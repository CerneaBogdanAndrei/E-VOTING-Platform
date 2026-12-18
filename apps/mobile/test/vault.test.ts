// Seiful cheilor de vot (Android Keystore, simulat aici): cu blocarea pornită, cheia secretă se sigilează fără
// deblocare și se deschide doar după ea; o deblocare veche se cere din nou o singură dată; o cheie invalidată de
// Android e tratată curat. Plus FLAG_SECURE, cerut de ecranele sensibile și oprit când nu mai e niciunul în față.

import { beforeEach, describe, expect, it, jest } from '@jest/globals'

const mockState = { key: false, authenticated: false, invalidated: false, secure: [] as boolean[] }
const mockError = (code: string) => Object.assign(new Error(code), { code })
jest.mock('../src/lib/native', () => ({
  nfcModule: null,
  securityModule: {
    setSecureScreen: (on: boolean) => (mockState.secure.push(on), true),
    vaultSupported: () => true,
    vaultHasKey: () => mockState.key,
    vaultCreateKey: () => ((mockState.key = true), true),
    vaultDeleteKey: () => ((mockState.key = false), true),
    vaultSeal: (plain: string) => {
      if (!mockState.key) throw mockError('NO_KEY')
      return `sigilat:${[...plain].reverse().join('')}`
    },
    vaultUnseal: async (sealed: string) => {
      if (!mockState.key) throw mockError('NO_KEY')
      if (mockState.invalidated) throw mockError('KEY_INVALIDATED')
      if (!mockState.authenticated) throw mockError('AUTH_REQUIRED')
      return [...sealed.replace('sigilat:', '')].reverse().join('')
    },
  },
}))
// useFocusEffect fără navigare: efectul rulează imediat, iar curățarea se păstrează ca „plecarea de pe ecran”
const mockCleanups: (() => void)[] = []
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => (() => void) | void) => {
    const cleanup = effect()
    if (cleanup) mockCleanups.push(cleanup)
  },
}))

import { renderHook } from '@testing-library/react-native'
import { secureScreenRequests, useSecureScreen } from '../src/lib/secure-screen'
import { createVault, deleteVault, seal, unseal, vaultActive, VaultInvalidatedError, VaultLockedError } from '../src/lib/vault'

const credential = { publicKey: 'a'.repeat(64), secretKey: 'b'.repeat(32) + 'c'.repeat(32) }

describe('seiful cheilor de vot', () => {
  beforeEach(() => {
    Object.assign(mockState, { key: false, authenticated: false, invalidated: false, secure: [] })
  })

  it('fără seif, cheia rămâne cum e; cu seiful pornit, se sigilează fără deblocare', () => {
    expect(seal(credential)).toEqual(credential)
    expect(createVault()).toBe(true)
    expect(vaultActive()).toBe(true)
    const sealed = seal(credential)
    expect(sealed.secretKey).toBe('')
    expect(sealed.sealed).toMatch(/^sigilat:/)
    expect(sealed.publicKey).toBe(credential.publicKey)
    // o cheie deja sigilată nu se sigilează a doua oară
    expect(seal(sealed)).toBe(sealed)
  })

  it('se deschide doar după deblocare (cerută o singură dată); anularea deblocării o lasă închisă', async () => {
    createVault()
    const sealed = seal(credential)
    const prompts: string[] = []
    const refuse = async () => (prompts.push('refuzat'), false)
    await expect(unseal(sealed, refuse)).rejects.toBeInstanceOf(VaultLockedError)
    const accept = async () => {
      prompts.push('deblocat')
      mockState.authenticated = true
      return true
    }
    await expect(unseal(sealed, accept)).resolves.toEqual(credential)
    // în fereastra de după deblocare, fără alt dialog
    await expect(unseal(sealed, accept)).resolves.toEqual(credential)
    expect(prompts).toEqual(['refuzat', 'deblocat'])
    // o cheie nesigilată (blocarea oprită) se întoarce direct
    await expect(unseal(credential, refuse)).resolves.toEqual(credential)
  })

  it('cheia invalidată de Android (blocarea ecranului scoasă) sau seiful șters: eroare clară, fără dialog inutil', async () => {
    createVault()
    const sealed = seal(credential)
    mockState.invalidated = true
    const never = async () => {
      throw new Error('nu trebuia cerută deblocarea')
    }
    const err = await unseal(sealed, never).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(VaultInvalidatedError)
    expect((err as Error).message).toMatch(/înscrie-te din nou/)
    deleteVault()
    await expect(unseal(sealed, never)).rejects.toBeInstanceOf(VaultInvalidatedError)
  })

  it('FLAG_SECURE: pornit cât timp un ecran sensibil e în față, oprit după ultimul', async () => {
    const first = await renderHook(() => useSecureScreen())
    const second = await renderHook(() => useSecureScreen())
    expect([secureScreenRequests(), mockState.secure, mockCleanups.length]).toEqual([2, [true, true], 2])
    mockCleanups.shift()!()
    expect(mockState.secure.at(-1)).toBe(true)
    mockCleanups.shift()!()
    expect(secureScreenRequests()).toBe(0)
    expect(mockState.secure).toEqual([true, true, true, false])
    await first.unmount()
    await second.unmount()
  })
})
