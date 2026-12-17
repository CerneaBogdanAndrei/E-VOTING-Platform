import { PRIVACY_SECTIONS } from '../api'
import { usePageTitle } from '../lib/usePageTitle'

/** „Confidențialitate”: același text ca în aplicație (`PRIVACY_SECTIONS`, din @evoting/api). */
export function Privacy() {
  usePageTitle('Confidențialitate')
  return (
    <article className="prose">
      <h1>Confidențialitate</h1>
      <p className="lead">Ce date folosește sistemul de vot, unde stau, cât timp se păstrează și cum se șterg.</p>
      {PRIVACY_SECTIONS.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      ))}
    </article>
  )
}
