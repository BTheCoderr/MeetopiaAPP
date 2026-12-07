import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { colors } from '@/theme/theme'

type Destination = 'vibe' | 'connections' | 'account'
const tabs = [
  { id: 'vibe', title: 'Vibe', href: '/sessions' },
  { id: 'connections', title: 'Connections', href: '/connections' },
  { id: 'account', title: 'Account', href: '/settings' },
] as const

export default function EditorialNav({ selected }: { selected: Destination }) {
  const router = useRouter()
  return <View style={styles.bar} accessibilityRole="tablist">
    {tabs.map(tab => {
      const active = tab.id === selected
      const color = active ? colors.brandBlueLight : colors.textMuted
      return <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => { if (!active) router.replace(tab.href); else if (tab.id === 'vibe') router.replace('/sessions') }} style={styles.tab}>
        <View style={styles.icon} accessible={false}>
          {tab.id === 'vibe' ? <View style={[styles.ring, { borderColor: color }]}><View style={[styles.innerRing, { borderColor: color }]} /></View> : tab.id === 'connections' ? <View style={[styles.bubble, { borderColor: color }]}><View style={[styles.tail, { borderColor: color }]} /></View> : <View style={styles.person}><View style={[styles.head, { borderColor: color }]} /><View style={[styles.shoulders, { borderColor: color }]} /></View>}
        </View>
        <Text style={[styles.label, { color }]}>{tab.title}</Text>
        {active && <View style={styles.dot} />}
      </Pressable>
    })}
  </View>
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#21192D', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#493B58', minHeight: 66, paddingHorizontal: 12, paddingVertical: 8 },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 5 },
  icon: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 23, height: 23, borderRadius: 12, borderWidth: 1.7, alignItems: 'center', justifyContent: 'center' },
  innerRing: { width: 13, height: 13, borderRadius: 7, borderWidth: 1.4 },
  bubble: { width: 22, height: 17, borderRadius: 5, borderWidth: 1.6, marginBottom: 4 },
  tail: { width: 6, height: 6, borderLeftWidth: 1.6, borderBottomWidth: 1.6, position: 'absolute', left: 3, bottom: -4, transform: [{ rotate: '-20deg' }], backgroundColor: '#21192D' },
  person: { alignItems: 'center', gap: 2 },
  head: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.6 },
  shoulders: { width: 22, height: 11, borderTopLeftRadius: 10, borderTopRightRadius: 10, borderWidth: 1.6 },
  label: { fontSize: 11, fontWeight: '600' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#BAA7FF' },
})
