import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { currentProduct } from '@/lib/currentProduct'
import { colors, displayFamily, radius } from '@/theme/theme'
import { ENCORE_OPTIONS, type EncoreChoice, type EncoreView } from '@/types/encore'

export default function EncoreCard({ connectionId }: { connectionId: string }) {
  const [data, setData] = useState<EncoreView | null>(null)
  const [selected, setSelected] = useState<EncoreChoice | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const response = await currentProduct.connections.encore.get(connectionId)
      setData(response)
      setSelected(response.mine)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Encore.')
    }
  }, [connectionId])

  useEffect(() => {
    let active = true
    // Defer the initial network callback beyond effect setup; no synchronous
    // React state updates in effects on React 19.3 / Expo SDK 58.
    void Promise.resolve().then(() => { if (active) void refresh() })
    return () => { active = false }
  }, [refresh])
  useEffect(() => {
    if (data?.status !== 'waiting') return
    const id = setInterval(() => { void refresh() }, 15000)
    return () => clearInterval(id)
  }, [data?.status, refresh])

  async function share() {
    if (!selected || busy) return
    setBusy(true)
    try {
      const response = await currentProduct.connections.encore.share(connectionId, selected)
      setData(response)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not share Encore.')
    } finally { setBusy(false) }
  }

  async function withdraw() {
    if (busy) return
    setBusy(true)
    try {
      const response = await currentProduct.connections.encore.withdraw(connectionId)
      setData(response)
      setSelected(null)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not withdraw your Encore.')
    } finally { setBusy(false) }
  }

  const labelFor = (id: string) => ENCORE_OPTIONS.find(item => item.id === id)?.label || id

  return <View style={styles.card}>
    <Text style={styles.eyebrow}>Encore</Text>
    <Text style={styles.title}>Where should your vibe go next?</Text>
    <Text style={styles.description}>Choose a follow-up idea you'd actually enjoy. A shared Spark Card appears only if you both choose to share.</Text>
    <View style={styles.options}>
      {ENCORE_OPTIONS.map(option => <Pressable accessibilityRole="button" accessibilityState={{ selected: selected === option.id }} key={option.id} onPress={() => setSelected(option.id)} style={[styles.choice, selected === option.id && styles.selected]}>
        <Text style={styles.label}>{selected === option.id ? '✓  ' : '+  '}{option.label}</Text>
      </Pressable>)}
    </View>
    <Pressable accessibilityRole="button" disabled={!selected || busy} style={[styles.share, (!selected || busy) && styles.disabled]} onPress={() => void share()}>
      <Text style={styles.shareText}>{busy ? 'Saving…' : 'Share my Encore idea'}</Text>
    </Pressable>
    {data?.status === 'waiting' ? <Text style={styles.waiting}>Your idea is saved. Your Spark Card stays private until your Connection shares theirs.</Text> : null}
    {data?.card ? <View style={styles.spark}>
      <Text style={styles.sparkEyebrow}>Spark Card</Text>
      <Text style={styles.sparkTitle}>{data.card.sameIdea ? 'Same idea. Same wavelength.' : 'Two ideas. One connection.'}</Text>
      <Text style={styles.sparkIdea}>You: {labelFor(data.card.mine)}</Text>
      <Text style={styles.sparkIdea}>Them: {labelFor(data.card.theirs)}</Text>
      <Text style={styles.sparkFoot}>Shared by choice · No private round answers saved</Text>
    </View> : null}
    {data?.mine ? <Pressable accessibilityRole="button" onPress={() => void withdraw()} style={styles.withdraw}><Text style={styles.withdrawText}>Withdraw my shared idea</Text></Pressable> : null}
    <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.refresh}><Text style={styles.refreshText}>Refresh Encore</Text></Pressable>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {!data && !error ? <ActivityIndicator style={{ marginTop: 12 }} color={colors.brandPurple} /> : null}
  </View>
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginVertical: 10, borderRadius: radius.lg, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.bgElevated, padding: 18 },
  eyebrow: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 26, fontWeight: '600', marginTop: 6 },
  description: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 8 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  choice: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44 },
  selected: { backgroundColor: colors.brandPurple, borderColor: colors.brandPurple },
  label: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  share: { backgroundColor: colors.brandPurple, borderRadius: radius.md, minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  shareText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  waiting: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 12 },
  spark: { marginTop: 16, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, padding: 16, backgroundColor: colors.surface },
  sparkEyebrow: { color: colors.brandBlueLight, fontSize: 13, fontWeight: '600' },
  sparkTitle: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 22, fontWeight: '600', marginTop: 6 },
  sparkIdea: { color: colors.textPrimary, fontSize: 15, marginTop: 8 },
  sparkFoot: { color: colors.textMuted, fontSize: 13, marginTop: 12 },
  withdraw: { alignItems: 'center', paddingTop: 14, minHeight: 44 },
  withdrawText: { color: colors.brandBlueLight, fontSize: 14, fontWeight: '600' },
  refresh: { alignItems: 'center', paddingTop: 10, minHeight: 44 },
  refreshText: { color: colors.textMuted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 14, marginTop: 10 },
})
