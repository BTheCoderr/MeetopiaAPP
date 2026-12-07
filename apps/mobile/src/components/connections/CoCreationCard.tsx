import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { currentProduct } from '@/lib/currentProduct'
import { colors, displayFamily, radius } from '@/theme/theme'

type CreationResponse = {
  creation: { themeId: string; activity: string; setting: string } | null
  labels: { theme: string; activity: string; setting: string } | null
}

export default function CoCreationCard({ connectionId }: { connectionId: string }) {
  const [data, setData] = useState<CreationResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const item = await currentProduct.connections.creation.get(connectionId)
      setData(item); setError(null)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load shared creation.') }
  }, [connectionId])
  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => { if (active) void load() })
    return () => { active = false }
  }, [load])
  function confirmRemove() {
    Alert.alert('Remove shared adventure?', 'Either member can withdraw the shared creation. Your Connection and messages will remain.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        setBusy(true)
        void currentProduct.connections.creation.remove(connectionId).then(next => { setData(next); setError(null) })
          .catch(cause => setError(cause instanceof Error ? cause.message : 'Could not remove creation.'))
          .finally(() => setBusy(false))
      } },
    ])
  }
  if (!data?.labels && !error) return data ? null : <ActivityIndicator color={colors.brandPurple} style={{ marginVertical: 12 }} />
  return <View style={styles.card}>
    {data?.labels ? <>
      <Text style={styles.kicker}>What you made together</Text>
      <Text style={styles.theme}>{data.labels.theme}</Text>
      <Text style={styles.title}>{data.labels.activity}</Text>
      <Text style={styles.setting}>{data.labels.setting}</Text>
      <Text style={styles.note}>Created together in The Bridge · saved after mutual Vibe and both approvals</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={confirmRemove} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Removing…' : 'Remove shared adventure'}</Text></Pressable>
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>
}
const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 10, padding: 18, borderRadius: radius.lg, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.bgElevated },
  kicker: { color: colors.textSecondary, fontWeight: '600', fontSize: 14 },
  theme: { color: colors.brandBlueLight, fontWeight: '600', marginTop: 12, fontSize: 14 },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontWeight: '600', fontSize: 24, marginTop: 4 },
  setting: { color: colors.textPrimary, fontSize: 16, marginTop: 6 },
  note: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 14 },
  button: { minHeight: 48, paddingVertical: 13, marginTop: 14, alignItems: 'center', justifyContent: 'center', borderColor: colors.borderStrong, borderWidth: 1, borderRadius: radius.md },
  buttonText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14 },
})
