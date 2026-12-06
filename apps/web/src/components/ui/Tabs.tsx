import { useRef, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Tab-uri după modelul WAI-ARIA: săgețile stânga/dreapta (și Home/End) mută între ele. Tab-ul ales vine din
 * adresă (lib/useTabParam.ts).
 */
export function Tabs<T extends string>({
  tabs,
  current,
  onChange,
  label,
  idPrefix,
}: {
  tabs: readonly (readonly [T, string])[]
  current: T
  onChange: (next: T) => void
  label: string
  idPrefix: string
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>())

  const onKey = (ev: KeyboardEvent) => {
    const i = tabs.findIndex(([k]) => k === current)
    let j = -1
    if (ev.key === 'ArrowRight') j = (i + 1) % tabs.length
    else if (ev.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length
    else if (ev.key === 'Home') j = 0
    else if (ev.key === 'End') j = tabs.length - 1
    if (j < 0) return
    ev.preventDefault()
    const key = tabs[j][0]
    onChange(key)
    refs.current.get(key)?.focus()
  }

  return (
    <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map(([key, text]) => (
        <button
          key={key}
          ref={(el) => {
            if (el) refs.current.set(key, el)
            else refs.current.delete(key)
          }}
          id={`${idPrefix}-tab-${key}`}
          type="button"
          role="tab"
          aria-selected={current === key}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={current === key ? 0 : -1}
          className="tab"
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** Conținutul tab-ului ales, legat de butonul lui (pentru cititoarele de ecran). */
export function TabPanel({ idPrefix, current, children }: { idPrefix: string; current: string; children: ReactNode }) {
  return (
    <div id={`${idPrefix}-panel`} role="tabpanel" aria-labelledby={`${idPrefix}-tab-${current}`}>
      {children}
    </div>
  )
}
