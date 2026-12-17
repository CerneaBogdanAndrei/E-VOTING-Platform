/**
 * Eroare întoarsă de API, cu codul HTTP (0 = serverul nu răspunde) și, la unele erori, un cod stabil pe care aplicația
 * îl poate recunoaște (de exemplu PA_DSC_REVOKED: certificatul Document Signer al documentului e revocat).
 */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    if (code) this.code = code
  }
}
