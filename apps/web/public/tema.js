// Tema aleasă (src/lib/theme.ts), pusă înainte de prima afișare, ca pagina să nu clipească. E un fișier
// separat, nu un <script> scris direct în index.html: politica de securitate (Content-Security-Policy) a
// site-ului permite doar scripturi de pe același server, niciunul scris în pagină.
try {
  var t = localStorage.getItem('evoting.tema')
  var dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
} catch {
  document.documentElement.dataset.theme = 'light'
}
