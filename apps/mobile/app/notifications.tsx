import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Screen from '@/components/ui/Screen'
import EditorialNav from '@/components/ui/EditorialNav'
import { currentProduct } from '@/lib/currentProduct'
import { isAuthFailure } from '@/lib/auth'
import type { NotificationItem } from '@/types/currentProduct'
import { colors, displayFamily, radius, spacing } from '@/theme/theme'

export default function AlertsScreen() {
  const router = useRouter()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useFocusEffect(useCallback(() => {
    let active = true
    setLoading(true); setError(null)
    void currentProduct.notifications.list().then(data => { if (active) setItems(data.notifications) }).catch(cause => {
      if (!active) return
      if (isAuthFailure(cause)) router.replace('/auth/signin')
      else setError('Could not load alerts. Please retry.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [router, attempt]))
  const markAll = async () => {
    if (busy) return
    setBusy(true); setError(null)
    try { const result = await currentProduct.notifications.markAllRead(); setItems(previous => previous.map(item => ({ ...item, readAt: item.readAt || result.readAt }))) }
    catch { setError('Could not mark alerts read. Please retry.') }
    finally { setBusy(false) }
  }
  const open = async (item: NotificationItem) => {
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (!item.readAt) { const result = await currentProduct.notifications.markRead([item.id]); setItems(previous => previous.map(row => row.id === item.id ? { ...row, readAt: result.readAt } : row)) }
      // Never follow arbitrary notification URLs. Only navigate to a known app route.
      const id = item.data?.connectionId
      if (typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)) router.push({ pathname: '/connections/[connectionId]', params: { connectionId: id } })
      else router.push('/connections')
    } catch { setError('Could not open this alert. Please retry.') }
    finally { setBusy(false) }
  }
  return <Screen scroll footer={<EditorialNav selected="alerts" />}>
    <Text style={styles.kicker}>Your activity</Text>
    <Text style={styles.title}>Alerts</Text>
    <Text style={styles.copy}>Messages and call attempts from your Connections.</Text>
    {items.some(item => !item.readAt) && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void markAll()} style={styles.action}><Text style={styles.link}>Mark all read</Text></Pressable>}
    {error && <View style={styles.card}><Text accessibilityRole="alert" style={styles.copy}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setAttempt(n => n + 1)} style={styles.action}><Text style={styles.link}>Retry</Text></Pressable></View>}
    {loading ? <ActivityIndicator color={colors.brandBlueLight} style={{ marginTop: 32 }} /> : !error && items.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>You're all caught up.</Text><Text style={styles.copy}>New activity will show here.</Text><Pressable accessibilityRole="button" onPress={() => router.push('/connections')} style={styles.action}><Text style={styles.link}>Open Connections</Text></Pressable></View> : items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={(item.readAt ? '' : 'Unread: ') + (item.title || 'Connection activity')} disabled={busy} onPress={() => void open(item)} style={styles.card}>
      <View style={styles.row}><View style={[styles.dot, item.readAt && { backgroundColor: colors.border }]} /><Text style={styles.itemTitle}>{item.title || 'Connection activity'}</Text></View>
      <Text style={styles.copy}>{item.body || ''}</Text><Text style={styles.date}>{new Date(item.createdAt).toLocaleString()}</Text>
    </Pressable>)}
  </Screen>
}
const styles = StyleSheet.create({
  kicker: { color: colors.brandBlueLight, fontSize: 13, marginTop: 18 },
  title: { fontFamily: displayFamily, fontSize: 42, color: colors.textPrimary, marginTop: 8 },
  copy: { color: colors.textSecondary, fontSize: 15, lineHeight: 23, marginTop: 8 },
  card: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 18, marginTop: 12 },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginVertical: spacing.sm },
  link: { color: colors.brandBlueLight, fontWeight: '600' },
  empty: { marginTop: 38, padding: 24, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  emptyTitle: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 26 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brandBlueLight },
  itemTitle: { flex: 1, color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  date: { color: colors.textMuted, fontSize: 12, marginTop: 9 },
})
