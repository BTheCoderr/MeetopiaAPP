import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Screen from '@/components/ui/Screen'
import Brandmark from '@/components/ui/Brandmark'
import EditorialNav from '@/components/ui/EditorialNav'
import ThemeExperience from '@/components/ui/ThemeExperience'
import { VIBE_THEMES } from '@/types/vibeThemes'
import { LinearGradient } from 'expo-linear-gradient'
import GradientButton from '@/components/ui/GradientButton'
import { accountStatus, isAuthFailure } from '@/lib/auth'
import { currentProduct } from '@/lib/currentProduct'
import { colors, displayFamily, radius, spacing } from '@/theme/theme'

export default function HomeScreen() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useFocusEffect(useCallback(() => {
    let active = true
    setReady(false)
    setError(null)
    void accountStatus().then(async ({ account, adultConfirmed }) => {
      if (!active) return
      if (!adultConfirmed) {
        router.replace('/onboarding/age-gate')
        return
      }
      const passport = await currentProduct.passport.get()
      if (!active) return
      if (!passport.complete) { router.replace('/onboarding/passport'); return }
      setName(account.name || account.username)
      setReady(true)
    }).catch(cause => {
      if (!active) return
      if (isAuthFailure(cause)) {
        router.replace('/auth/signin')
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not connect to Meetopia.')
      }
    })
    return () => { active = false }
  }, [router, attempt]))

  if (!ready) return <Screen center>
    {error ? <>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Pressable onPress={() => setAttempt(n => n + 1)} style={styles.retry}><Text style={styles.retryText}>Retry</Text></Pressable>
    </> : <View style={styles.loadingBrand}><Brandmark size={96} /><ActivityIndicator color={colors.brandBlueLight} accessibilityLabel="Loading Meetopia" /></View>}
  </Screen>

  return <Screen scroll footer={<EditorialNav selected="home" />}>
    <View style={styles.top}>
      <View style={styles.brandRow}><Brandmark size={34} showWordmark={false} /><Text style={styles.wordmark}><Text style={styles.accent}>Meet</Text>opia</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Account and safety" onPress={() => router.push('/settings')} style={styles.avatar}><Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text></Pressable>
    </View>
    <Text style={styles.welcome}>Hey, {name}.</Text>
    <Text style={styles.headline}>Find your kind{'\n'}of chemistry.</Text>
    <Text style={styles.subtext}>A good conversation is a beautiful place to start.</Text>
    <LinearGradient colors={['#38274A', '#241C32']} style={styles.passport}>
      <View style={styles.passportRing} />
      <View style={styles.passportRingInner} />
      <Text style={styles.kicker}>Your Chemistry Passport</Text>
      <Text style={styles.passportTitle}>Common ground comes first.</Text>
      <Text style={styles.passportCopy}>Your interests and intentions help shape your next introduction.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/onboarding/passport', params: { from: 'settings' } })} style={styles.passportLink}><Text style={styles.link}>Edit your Passport ↗</Text></Pressable>
    </LinearGradient>
    <View style={styles.section}><Text style={styles.sectionTitle}>Vibe Sessions</Text><Pressable accessibilityRole="button" onPress={() => router.push('/sessions')} hitSlop={8}><Text style={styles.link}>View all ↗</Text></Pressable></View>
    <View style={styles.themes}>{VIBE_THEMES.map((theme, index) => <ThemeExperience key={theme.id} theme={theme} index={index} compact onPress={() => router.push({ pathname: '/chat/video', params: { themeId: theme.id } })} />)}</View>
    <GradientButton label="Your Connections" variant="outline" onPress={() => router.push('/connections')} style={styles.spaced} />
    <Text style={styles.safetyText}>18+ · Both people agree before video. Report, block or leave at any time.</Text>
  </Screen>
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadingBrand: { alignItems: 'center', gap: 24 },
  wordmark: { fontFamily: displayFamily, fontSize: 27, color: colors.textPrimary, letterSpacing: -0.5 },
  accent: { color: colors.brandBlueLight },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#725995', backgroundColor: '#302440' },
  avatarText: { color: '#E1CBFF', fontSize: 17, fontWeight: '600' },
  welcome: { color: colors.brandBlueLight, fontSize: 15, marginBottom: 9 },
  headline: { fontFamily: displayFamily, fontSize: 40, fontWeight: '500', color: colors.textPrimary, letterSpacing: -1.1, lineHeight: 45 },
  subtext: { color: colors.textSecondary, fontSize: 15, marginTop: 10, lineHeight: 23 },
  passport: { marginTop: 26, padding: 20, borderRadius: 22, borderWidth: 1, borderColor: '#58436C', overflow: 'hidden' },
  passportRing: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderColor: '#5C4875', borderWidth: 12, right: -70, top: -90 },
  passportRingInner: { position: 'absolute', width: 112, height: 112, borderRadius: 56, borderColor: '#654D80', borderWidth: 5, right: -40, top: -60 },
  kicker: { color: '#D4B7FF', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  passportTitle: { fontFamily: displayFamily, fontSize: 24, color: colors.textPrimary, marginBottom: 8 },
  passportCopy: { color: colors.textSecondary, maxWidth: 245, fontSize: 14, lineHeight: 21 },
  passportLink: { alignSelf: 'flex-start', marginTop: 14, minHeight: 44, justifyContent: 'center' },
  link: { color: colors.brandBlueLight, fontSize: 13, fontWeight: '600' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 30, marginBottom: 14 },
  sectionTitle: { fontFamily: displayFamily, fontSize: 28, color: colors.textPrimary },
  themes: { gap: 13 },
  spaced: { marginTop: 22 },
  safetyText: { marginTop: 18, marginBottom: 8, color: colors.textMuted, fontSize: 12, lineHeight: 19 },
  error: { color: colors.danger, fontSize: 15, textAlign: 'center', padding: spacing.lg },
  retry: { backgroundColor: colors.brandPurple, borderRadius: radius.md, minHeight: 48, paddingHorizontal: 18, paddingVertical: 14, marginTop: spacing.md, justifyContent: 'center' },
  retryText: { color: '#fff', fontWeight: '600', fontSize: 16, textAlign: 'center' },
})
