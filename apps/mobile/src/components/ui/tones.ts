import type { Palette } from '../../lib/theme'

/** Nuanțele semantice folosite de etichete și mesaje. */
export type Tone = 'neutral' | 'ok' | 'warn' | 'bad' | 'accent'

export function toneColors(colors: Palette, tone: Tone): { bg: string; border: string; fg: string } {
  switch (tone) {
    case 'ok':
      return { bg: colors.okSoft, border: colors.okLine, fg: colors.ok }
    case 'warn':
      return { bg: colors.warnSoft, border: colors.warnLine, fg: colors.warn }
    case 'bad':
      return { bg: colors.badSoft, border: colors.badLine, fg: colors.bad }
    case 'accent':
      return { bg: colors.accentSoft, border: colors.accentLine, fg: colors.accent2 }
    default:
      return { bg: colors.surface2, border: colors.line, fg: colors.ink2 }
  }
}
