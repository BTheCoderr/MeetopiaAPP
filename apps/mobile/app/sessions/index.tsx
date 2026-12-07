import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Screen from '@/components/ui/Screen'
import BackLink from '@/components/ui/BackLink'
import { VIBE_THEMES } from '@/types/vibeThemes'
import { colors, displayFamily, radius, spacing } from '@/theme/theme'

const SWATCH: Record<string, string> = {
  'music-memories': '#3A2C55',
  'weekend-adventures': '#2C4034',
  'curious-minds': '#243352',
}

export default function ChooseVibeSession() {
  const router = useRouter()
  return <Screen scroll>
    <BackLink label="Meetopia" onPress={() => router.replace('/')} />
    <Text style={styles.eyebrow}>Find common ground.</Text>
    <Text style={styles.title}>Choose a Vibe Session.</Text>
    <Text style={styles.copy}>Pick an experience you want to share. We look for an available adult with the same theme and a compatible Chemistry Passport. Both of you choose whether to meet.</Text>
    <View style={styles.cards}>
      {VIBE_THEMES.map(theme => <Pressable key={theme.id} accessibilityRole="button" accessibilityLabel={`Choose ${theme.title}`} style={styles.card} onPress={() => router.push({ pathname: '/chat/video', params: { themeId: theme.id } })}>
        <View accessible={false} style={[styles.swatch, { backgroundColor: SWATCH[theme.id] || colors.bgElevated }]}><Text style={styles.themeIcon}>{theme.icon}</Text></View>
        <View style={styles.cardText}><Text style={styles.cardTitle}>{theme.title}</Text><Text style={styles.cardDesc}>{theme.tagline}</Text></View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>)}
    </View>
    <Text style={styles.note}>Start with The Spark, The Curveball and The Real Talk, then build a shared adventure in The Bridge. Both must approve the same proposal before a mutual Vibe can save it.</Text>
  </Screen>
}
const styles = StyleSheet.create({
  eyebrow: { color: colors.textMuted, fontSize: 14, marginTop: spacing.xl },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 34, fontWeight: '600', marginTop: 8, letterSpacing: -0.4 },
  copy: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 15 },
  cards: { gap: 12, marginTop: 27 },
  card: { padding: 16, backgroundColor: 'transparent', borderColor: colors.border, borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, flexDirection: 'row', alignItems: 'center', minHeight: 84 },
  swatch: { width: 52, height: 52, borderRadius: radius.sm, marginRight: 14, alignItems: 'center', justifyContent: 'center' },
  themeIcon: { color: colors.textPrimary, fontSize: 29 },
  cardText: { flex: 1, gap: 4 },
  cardTitle: { color: '#fff', fontWeight: '600', fontSize: 17 },
  cardDesc: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  arrow: { color: colors.textMuted, fontSize: 22 },
  note: { color: colors.textMuted, marginTop: 22, fontSize: 13, lineHeight: 20, marginBottom: 25 },
})
