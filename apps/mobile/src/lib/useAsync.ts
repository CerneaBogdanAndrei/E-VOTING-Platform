// Încărcarea datelor într-un ecran: hook-ul comun din @evoting/api, construit cu React-ul acestei aplicații.
import * as React from 'react'
import { createUseAsync } from '../api'

export type { AsyncState } from '../api'
export const useAsync = createUseAsync(React)
