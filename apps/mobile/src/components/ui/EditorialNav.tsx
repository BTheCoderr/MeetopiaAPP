import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { colors } from '@/theme/theme'

type Destination = 'home' | 'vibe' | 'connections' | 'alerts' | 'account'
const tabs = [
  { id: 'home', title: 'Home', href: '/' },
  { id: 'vibe', title: 'Vibe', href: '/sessions' },
  { id: 'connections', title: 'Connections', href: '/connections' },
  { id: 'alerts', title: 'Alerts', href: '/notifications' },
  { id: 'account', title: 'Account', href: '/settings' },
] as const

export default function EditorialNav({ selected }: { selected: Destination }) {
  const router = useRouter()
  return <View style={styles.bar} accessibilityRole="tablist">
    {tabs.map(tab => {
      const active = tab.id === selected
      const color = active ? colors.brandBlueLight : colors.textMuted
      return <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => { if (!active) router.replace(tab.href) }} style={styles.tab}>
        <View style={styles.icon} accessible={false}>
          {tab.id === 'home' ? <View style={[styles.house, { borderColor: color }]}><View style={[styles.roof, { borderColor: color }]} /></View> : tab.id === 'alerts' ? <View style={[styles.bell, { borderColor: color }]}><View style={[styles.clapper, { backgroundColor: color }]} /></View> : tab.id === 'vibe' ? <View style={[styles.ring, { borderColor: color }]}><View style={[styles.innerRing, { borderColor: color }]} /></View> : tab.id === 'connections' ? <View style={[styles.bubble, { borderColor: color }]}><View style={[styles.tail, { borderColor: color }]} /></View> : <View style={styles.person}><View style={[styles.head, { borderColor: color }]} /><View style={[styles.shoulders, { borderColor: color }]} /></View>}
        </View>
        <Text numberOfLines={1} style={[styles.label, { color }]}>{tab.title}</Text>
        {active && <View style={styles.dot} />}
      </Pressable>
    })}
  </View>
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#21192D', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#493B58', minHeight: 66, paddingHorizontal: 4, paddingVertical: 8 },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 5 },
  icon: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 23, height: 23, borderRadius: 12, borderWidth: 1.7, alignItems: 'center', justifyContent: 'center' },
  innerRing: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.4 },
  bubble: { width: 22, height: 17, borderRadius: 5, borderWidth: 1.6, marginBottom: 4 },
  tail: { width: 6, height: 6, borderLeftWidth: 1.6, borderBottomWidth: 1.6, position: 'absolute', left: 3, bottom: -4, transform: [{ rotate: '-20deg' }], backgroundColor: '#21192D' },
  person: { alignItems: 'center', gap: 2 },
  head: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.6 },
  shoulders: { width: 22, height: 11, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderWidth: 1.6 },
  house: { width: 18, height: 16, marginTop: 6, borderWidth: 1.6, borderTopWidth: 0, borderRadius: 2 },
  roof: { position: 'absolute', width: 15, height: 15, top: -7, left: 0, borderTopWidth: 1.6, borderLeftWidth: 1.6, transform: [{ rotate: '45deg' }] },
  bell: { width: 18, height: 19, borderWidth: 1.6, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  clapper: { position: 'absolute', width: 5, height: 3, bottom: -5, alignSelf: 'center', borderRadius: 2 },
  label: { fontSize: 10, fontWeight: '600' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#BAA7FF' },
})
