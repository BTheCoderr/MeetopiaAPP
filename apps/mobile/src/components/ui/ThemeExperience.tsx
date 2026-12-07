import { View, Text, StyleSheet, Pressable } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { colors, displayFamily } from '@/theme/theme'
import { VIBE_THEMES } from '@/types/vibeThemes'

type Theme = typeof VIBE_THEMES[number]
const accents = [
  { stops: ['#38264F', '#21182F'] as const, line: '#8C71BD', bright: '#D4B7FF' },
  { stops: ['#52343E', '#2B202C'] as const, line: '#A9776D', bright: '#F6C4A9' },
  { stops: ['#254445', '#192B34'] as const, line: '#659B93', bright: '#A7E0CA' },
]
export default function ThemeExperience({ theme, index, onPress, compact = false }: { theme: Theme; index: number; onPress: () => void; compact?: boolean }) {
  const palette = accents[index % accents.length]
  return <Pressable accessibilityRole="button" accessibilityLabel={'Choose ' + theme.title} onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <LinearGradient colors={palette.stops} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.art, compact && styles.compact]}>
      <View pointerEvents="none" accessible={false} style={styles.motif}>
        {[110, 84, 56].map((size, i) => <View key={size} style={[styles.orbit, { width: size, height: size, borderRadius: index === 1 ? 18 : size / 2, borderColor: palette.line, transform: [{ rotate: index === 1 ? '35deg' : '0deg' }, { translateX: index === 2 ? (i - 1) * 12 : 0 }] }]} />)}
        <Text style={[styles.symbol, { color: palette.bright }]}>{theme.icon}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.number, { color: palette.bright }]}>0{index + 1} / Vibe Session</Text>
        <Text style={styles.title}>{theme.title}</Text>
        <Text style={styles.description}>{theme.tagline}</Text>
        <View style={styles.action}><Text style={styles.actionText}>Explore session</Text><Text style={[styles.arrow, { color: palette.bright }]}>↗</Text></View>
      </View>
    </LinearGradient>
  </Pressable>
}
const styles = StyleSheet.create({
  card: { borderRadius: 23, overflow: 'hidden', borderWidth: 1, borderColor: '#4C3E5B' },
  pressed: { opacity: 0.86 },
  art: { minHeight: 186, padding: 20, justifyContent: 'center', overflow: 'hidden' },
  compact: { minHeight: 164 },
  motif: { position: 'absolute', right: -4, top: 16, width: 118, height: 118, alignItems: 'center', justifyContent: 'center' },
  orbit: { position: 'absolute', borderWidth: 1.2, opacity: 0.65 },
  symbol: { fontSize: 46, lineHeight: 54 },
  text: { maxWidth: '70%', gap: 8 },
  number: { fontSize: 11, fontWeight: '600', letterSpacing: 0.25 },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 25, fontWeight: '500', lineHeight: 30 },
  description: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  actionText: { color: colors.textPrimary, fontSize: 12, fontWeight: '600' },
  arrow: { fontSize: 18 },
})
