import { StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Screen from '@/components/ui/Screen'
import BackLink from '@/components/ui/BackLink'
import EditorialNav from '@/components/ui/EditorialNav'
import ThemeExperience from '@/components/ui/ThemeExperience'
import { VIBE_THEMES } from '@/types/vibeThemes'
import { colors, displayFamily } from '@/theme/theme'

export default function ChooseVibeSession() {
  const router = useRouter()
  return <Screen scroll footer={<EditorialNav selected="vibe" />}>
    <BackLink label="Meetopia" onPress={() => router.replace('/')} />
    <Text style={styles.eyebrow}>Find common ground.</Text>
    <Text style={styles.title}>Choose your{ '\n' }kind of Vibe.</Text>
    <Text style={styles.copy}>Choose a theme you love. We look for an available adult with a compatible Chemistry Passport. Both of you decide whether to meet.</Text>
    <View style={styles.cards}>
      {VIBE_THEMES.map((theme, index) => <ThemeExperience key={theme.id} theme={theme} index={index} onPress={() => process.env.EXPO_PUBLIC_MEETOPIA_EDGE_ENABLED==='true'?router.push({pathname:'/edge-pilot',params:{themeId:theme.id}}):router.push({ pathname: '/chat/video', params: { themeId: theme.id } })} />)}
    </View>
    <View style={styles.bridge}><Text style={styles.bridgeTitle}>The Bridge</Text><Text style={styles.note}>The Spark, The Curveball and The Real Talk lead to a shared adventure you both approve. A Connection is saved only when the Vibe is mutual.</Text></View>
  </Screen>
}
const styles = StyleSheet.create({
  eyebrow: { color: colors.brandBlueLight, fontSize: 13, marginTop: 24 },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 42, fontWeight: '500', marginTop: 10, letterSpacing: -1, lineHeight: 46 },
  copy: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 14 },
  cards: { gap: 14, marginTop: 25 },
  bridge: { marginTop: 24, borderTopWidth: 1, borderColor: colors.border, paddingTop: 18 },
  bridgeTitle: { fontFamily: displayFamily, fontSize: 23, color: colors.textPrimary },
  note: { color: colors.textSecondary, marginTop: 8, fontSize: 13, lineHeight: 20, marginBottom: 20 },
})
