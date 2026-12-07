import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PUBLIC_LINKS } from '@/config/links'
import { colors, displayFamily, radius } from '@/theme/theme'

export default function ConnectionHelp({ visible, onClose, mediaReady, signalingReady }: { visible: boolean; onClose: () => void; mediaReady?: boolean; signalingReady?: boolean }) {
  const sections = [
    { title: 'Camera and microphone', copy: Platform.OS === 'web' ? 'Allow camera and microphone access in your browser site settings, then reload.' : 'Open your device Settings, find Meetopia, and allow Camera and Microphone. Close other camera apps, then return and reopen the Vibe Room.' },
    { title: 'Waiting for an introduction', copy: 'Both people must accept. Another available adult must choose the same theme and have a compatible Chemistry Passport. No match yet does not necessarily mean your connection is broken.' },
    { title: 'Video freezes or disconnects', copy: 'Check your connection, close bandwidth-heavy apps and try another trusted Wi-Fi or cellular network. Leave and rejoin if needed.' },
    { title: 'Restricted networks', copy: 'Some networks block direct video connections. A TURN relay may be needed; successful relay service is not guaranteed. Try another trusted network. Do not disable your firewall or other security protections.' },
    { title: 'Still need help?', copy: 'Contact support with your device, approximate time and error message. Do not include passwords, private messages or video recordings.' },
  ]
  return <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
    <SafeAreaView style={styles.overlay}>
      <View style={styles.sheet} accessibilityViewIsModal>
        <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>Connection help</Text><Pressable accessibilityRole="button" accessibilityLabel="Close connection help" onPress={onClose} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable></View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {typeof mediaReady === 'boolean' && <Text style={styles.status}>Camera/microphone: {mediaReady ? 'Ready' : 'Not ready'}</Text>}
          {typeof signalingReady === 'boolean' && <Text style={styles.status}>Signaling: {signalingReady ? 'Connected' : 'Not connected'}</Text>}
          {typeof signalingReady === 'boolean' && <Text style={styles.note}>Signaling status alone does not confirm video or TURN connectivity.</Text>}
          {sections.map(section => <View key={section.title} style={styles.section}><Text style={styles.heading}>{section.title}</Text><Text style={styles.copy}>{section.copy}</Text></View>)}
          {Platform.OS !== 'web' && <Pressable accessibilityRole="button" style={styles.linkButton} onPress={() => void Linking.openSettings().catch(() => {})}><Text style={styles.link}>Open device settings</Text></Pressable>}
          <Pressable accessibilityRole="link" style={styles.linkButton} onPress={() => void Linking.openURL(PUBLIC_LINKS.support).catch(() => {})}><Text style={styles.link}>Meetopia support ↗</Text></Pressable>
        </ScrollView>
        <View style={styles.footer}><Pressable accessibilityRole="button" style={styles.button} onPress={onClose}><Text style={styles.buttonText}>Got it</Text></Pressable></View>
      </View>
    </SafeAreaView>
  </Modal>
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '94%', width: '100%', maxWidth: 500, alignSelf: 'center', backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 18, borderBottomWidth: 1, borderColor: colors.border },
  title: { flex: 1, fontFamily: displayFamily, fontSize: 25, color: colors.textPrimary },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.textPrimary, fontSize: 30 },
  scroll: { flexShrink: 1 }, content: { padding: 18, gap: 16 },
  status: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  section: { gap: 6 }, heading: { color: colors.brandBlueLight, fontSize: 16, fontWeight: '600' },
  copy: { color: colors.textSecondary, fontSize: 15, lineHeight: 23 },
  linkButton: { minHeight: 44, justifyContent: 'center' }, link: { color: colors.brandBlueLight, fontWeight: '600' },
  footer: { padding: 14, borderTopWidth: 1, borderColor: colors.border },
  button: { minHeight: 48, backgroundColor: colors.brandPurple, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
})
