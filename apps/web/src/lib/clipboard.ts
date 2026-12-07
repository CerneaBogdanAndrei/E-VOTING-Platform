/**
 * Copiază un text. Pe o adresă fără HTTPS (de exemplu în rețeaua locală) browserul nu oferă `navigator.clipboard`,
 * deci acolo se copiază prin varianta veche, cu o zonă de text ascunsă.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // încearcă varianta veche
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()
  return ok
}
