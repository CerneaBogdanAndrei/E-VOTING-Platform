/**
 * URL-ul serverului (la construirea site-ului, VITE_API_URL). Necompletat = serverul integrat: același
 * backend rulează în browser, cu datele păstrate în acest browser (modul demonstrativ).
 */
export const API_URL: string | undefined = import.meta.env.VITE_API_URL || undefined
