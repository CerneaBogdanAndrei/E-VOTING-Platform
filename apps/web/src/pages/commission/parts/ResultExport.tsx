import { useState } from 'react'
import { api, buildResultExport, resultExportCsv, resultExportFileName, resultExportJson, type Election } from '../../../api'

/**
 * „Export rezultate”: rezultatul publicat, ca fișier CSV (pentru calcul tabelar) sau JSON (pentru programe), cu
 * metadatele scrutinului, voturile și procentele fiecărei opțiuni, hash-ul registrului și marca de timp. Datele vin
 * din pachetul de audit (un singur instantaneu); fișierul nu conține nimic despre alegători.
 */
export function ResultExport({ election }: { election: Election }) {
  const [busy, setBusy] = useState<'csv' | 'json'>()
  const [error, setError] = useState<string>()

  const download = async (format: 'csv' | 'json') => {
    setBusy(format)
    setError(undefined)
    try {
      const x = buildResultExport(await api.getAuditBundle(election.id))
      const blob =
        format === 'csv'
          ? new Blob([resultExportCsv(x)], { type: 'text/csv;charset=utf-8' })
          : new Blob([resultExportJson(x)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = resultExportFileName(election.id, format)
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <div className="card">
      <h3>Export rezultate</h3>
      <p className="hint">
        Rezultatul publicat, cu datele scrutinului, voturile și procentele fiecărei opțiuni, hash-ul registrului și marca de timp: CSV pentru un program de
        calcul tabelar, JSON pentru alte programe. Nu conține nimic despre alegători.
      </p>
      <div className="row gap-s mt-s">
        <button type="button" className="btn" disabled={!!busy} onClick={() => download('csv')}>
          {busy === 'csv' ? 'Se pregătește…' : 'Export rezultate (CSV)'}
        </button>
        <button type="button" className="btn" disabled={!!busy} onClick={() => download('json')}>
          {busy === 'json' ? 'Se pregătește…' : 'Export rezultate (JSON)'}
        </button>
      </div>
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
    </div>
  )
}
