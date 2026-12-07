import { Platform } from 'react-native'
import tokens from '../../../../design/tokens.json'

/**
 * Meetopia mobile tokens. Values come from design/tokens.json, the same
 * source the website uses.
 */
export const colors = {
  bg: tokens.color.night,
  bgElevated: tokens.color.nightRaised,
  surface: 'rgba(255,255,255,0.06)',
  surfaceStrong: 'rgba(255,255,255,0.10)',
  surfacePressed: 'rgba(255,255,255,0.14)',
  border: tokens.color.nightLine,
  borderStrong: 'rgba(255,255,255,0.22)',

  textPrimary: tokens.color.nightText,
  textSecondary: tokens.color.nightTextSoft,
  textMuted: tokens.color.nightMuted,

  brandPurple: tokens.color.violet,
  brandBlue: tokens.color.blue,
  brandBlueLight: tokens.color.nightSignal,
  accent: tokens.color.violet,

  success: tokens.color.nightSuccess,
  successSoft: 'rgba(61,220,132,0.16)',
  danger: tokens.color.nightDanger,
  dangerSoft: 'rgba(255,107,97,0.16)',
  warning: '#E6C15A',
  warningSoft: 'rgba(230,193,90,0.16)',

  paper: tokens.color.paper,
  ink: tokens.color.ink,
} as const

export const brandGradient = [tokens.color.violet, tokens.color.violetDeep] as const
export const brandGradientSoft = ['rgba(91,52,214,0.22)', 'rgba(44,75,214,0.18)'] as const

export const radius = {
  sm: tokens.radius.sm,
  md: tokens.radius.md,
  lg: tokens.radius.lg,
  xl: 24,
  pill: 999,
} as const

export const spacing = {
  xs: tokens.space.xs,
  sm: tokens.space.sm,
  md: tokens.space.md,
  lg: tokens.space.lg,
  xl: tokens.space.xl,
  xxl: tokens.space.xxl,
} as const

export const MAX_CONTENT_WIDTH = 520

/** Editorial display face. iOS uses Georgia, the system serif, so the app
 * does not ship a second copy of the webfont. */
export const displayFamily = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' })

export const font = {
  title: { fontFamily: displayFamily, fontSize: 34, fontWeight: '600' as const, color: colors.textPrimary, letterSpacing: -0.4 },
  heading: { fontFamily: displayFamily, fontSize: 26, fontWeight: '600' as const, color: colors.textPrimary, letterSpacing: -0.3 },
  body: { fontSize: 16, fontWeight: '400' as const, color: colors.textSecondary, lineHeight: 23 },
  label: { fontSize: 13, fontWeight: '600' as const, color: colors.textMuted },
}
