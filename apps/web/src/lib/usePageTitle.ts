import { useEffect } from 'react'

/**
 * Titlul din bara browserului (și din istoric): „Rezultat – Vot verificabil”. Cu `enabled` fals, titlul îl pune
 * altă componentă (de exemplu paginile comisiei, după ce poarta de acces le lasă să se afișeze).
 */
export function usePageTitle(title: string | undefined, enabled = true) {
  useEffect(() => {
    if (enabled) document.title = title ? `${title} – Vot verificabil` : 'Vot verificabil'
  }, [title, enabled])
}
