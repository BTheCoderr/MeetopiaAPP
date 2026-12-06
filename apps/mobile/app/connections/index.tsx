import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import BackLink from '../../src/components/ui/BackLink'
import { currentProduct } from '../../src/lib/currentProduct'
import { getAuthenticatedSocket } from '../../src/lib/socket'
import type { ConnectionSummary, Person } from '../../src/types/currentProduct'
import { colors, displayFamily, radius } from '../../src/theme/theme'

function lastSeenLabel(person: Person, online: boolean) {
  if (online) return 'Online'
  if (!person.lastSeenAt) return 'Offline'
  const minutes = Math.floor((Date.now() - new Date(person.lastSeenAt).getTime()) / 60_000)
  if (minutes < 2) return 'Active recently'
  if (minutes < 60) return `Active ${minutes}m ago`
  if (minutes < 24 * 60) return `Active ${Math.floor(minutes / 60)}h ago`
  return 'Offline'
}

export default function ConnectionsScreen() {
  const [items, setItems] = useState<ConnectionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [online, setOnline] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    try {
      setError(null)
      const data = await currentProduct.connections.list()
      setItems(data.connections)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load connections')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let mounted = true
    void Promise.resolve().then(() => { if (mounted) return load() })
    return () => { mounted = false }
  }, [load])

  useEffect(() => {
    if (!items.length) return
    let active = true
    let timer: ReturnType<typeof setInterval> | null = null
    let cleanup: (() => void) | null = null
    const proofs = items.map(item => item.realtimeProof)
    void getAuthenticatedSocket().then(socket => {
      if (!active) return
      const onPresence = ({ presence }: { presence?: { connectionId: string; online: boolean }[] }) => {
        if (!presence) return
        setOnline(current => {
          const next = { ...current }
          presence.forEach(item => { next[item.connectionId] = item.online })
          return next
        })
      }
      const query = () => socket.emit('connection-presence-query', { proofs })
      socket.on('connection-presence-result', onPresence)
      query()
      timer = setInterval(query, 15_000)
      cleanup = () => { socket.off('connection-presence-result', onPresence) }
    }).catch(() => {})
    return () => { active = false; if (timer) clearInterval(timer); cleanup?.() }
  }, [items])

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <BackLink label="Home" />
        <Text style={styles.eyebrow}>People you both chose</Text>
        <Text style={styles.title}>Connections</Text>
        <Text style={styles.subtitle}>Mutual vibes live here. Keep talking or call again.</Text>
      </View>
      {loading ? <ActivityIndicator style={styles.loader} /> : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load() }} />}
          contentContainerStyle={items.length ? styles.list : styles.emptyList}
          ListEmptyComponent={<Text style={styles.empty}>{error || 'No Connections yet. Meet someone in a Vibe Room. A Connection is saved only when you both choose it.'}</Text>}
          renderItem={({ item }) => {
            const name = item.person.displayName || item.person.username || 'Connection'
            return (
              <Pressable style={styles.row} onPress={() => router.push(`/connections/${item.id}`)}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{name.slice(0, 1).toUpperCase()}</Text></View>
                <View style={styles.copy}>
                  <View style={styles.nameRow}><Text style={styles.name}>{name}</Text>{item.unreadCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{item.unreadCount}</Text></View>}</View>
                  <Text numberOfLines={1} style={styles.preview}>{item.lastMessage?.content || 'You matched. Say something.'}</Text>
                  <Text style={styles.presence}>{lastSeenLabel(item.person, online[item.id] === true)}</Text>
                </View>
              </Pressable>
            )
          }}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 18 },
  eyebrow: { color: colors.textSecondary, fontSize: 14 },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 40, fontWeight: '600', marginTop: 6, letterSpacing: -0.6 },
  subtitle: { color: colors.textSecondary, fontSize: 16, lineHeight: 23, marginTop: 8 },
  loader: { marginTop: 50 },
  list: { paddingHorizontal: 16, paddingBottom: 30 },
  emptyList: { flexGrow: 1, justifyContent: 'center', padding: 30 },
  empty: { color: colors.textSecondary, textAlign: 'center', fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 10, borderRadius: radius.lg, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, minHeight: 76 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandPurple, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.textPrimary, fontSize: 20, fontWeight: '600' },
  copy: { flex: 1, marginLeft: 13 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { color: colors.textPrimary, fontSize: 17, fontWeight: '600', flex: 1 },
  preview: { color: colors.textMuted, marginTop: 4, fontSize: 14 },
  presence: { color: colors.brandBlueLight, marginTop: 4, fontSize: 13, fontWeight: '600' },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.brandPurple, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.textPrimary, fontWeight: '600', fontSize: 12 },
})
