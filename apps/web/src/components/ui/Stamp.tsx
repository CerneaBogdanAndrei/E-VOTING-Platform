/**
 * Ștampila (ca „VOTAT” din aplicația de telefon), pe site „VERIFICAT”: apare când verificarea publică trece.
 * E decorativă: rezultatul verificării e scris și în text, lângă ea.
 */
export function Stamp({ word, caption }: { word: string; caption?: string }) {
  return (
    <div className="stamp" aria-hidden="true">
      <div className="stamp-inner">
        <span className="stamp-word">{word}</span>
        {caption && <span className="stamp-caption">{caption}</span>}
      </div>
    </div>
  )
}
