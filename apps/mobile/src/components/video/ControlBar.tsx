import { View, TouchableOpacity, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { layout } from './mobileLayout'
import { colors } from '@/theme/theme'

interface Props {
  hasPeer: boolean
  isSearching: boolean
  isSocketConnected: boolean
  canStart: boolean
  onStart: () => void
  onNext: () => void
  onLeave: () => void
  onToggleMute: () => void
  onToggleCamera: () => void
  onFlipCamera: () => void
  onVibe: () => void
  canVibe: boolean
  onReport: () => void
  onBlock: () => void
  onHelp: () => void
  isMuted: boolean
  isCameraOff: boolean
  myVibeSent: boolean
  mutualVibe: boolean
}

export default function ControlBar({
  hasPeer,
  isSearching,
  isSocketConnected,
  canStart,
  onStart,
  onNext,
  onLeave,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onVibe,
  canVibe,
  onReport,
  onBlock,
  onHelp,
  isMuted,
  isCameraOff,
  myVibeSent,
  mutualVibe,
}: Props) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[layout.controls, { bottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      {mutualVibe && (
        <Text style={styles.vibeBanner}>Connection saved — you can keep talking</Text>
      )}
      <View style={layout.controlRow}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={isMuted ? 'Unmute microphone' : 'Mute microphone'} style={[layout.controlBtn, isMuted && styles.active]} onPress={onToggleMute}>
          <Text style={styles.icon}>{isMuted ? '🔇' : '🎤'}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={isCameraOff ? 'Turn on camera' : 'Turn off camera'} style={[layout.controlBtn, isCameraOff && styles.active]} onPress={onToggleCamera}>
          <Text style={styles.icon}>{isCameraOff ? '🚫' : '📹'}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Flip camera" style={layout.controlBtn} onPress={onFlipCamera} disabled={isCameraOff}>
          <Text style={styles.icon}>↻</Text>
        </TouchableOpacity>
        {!hasPeer ? (
          <TouchableOpacity
            style={[layout.controlBtn, layout.controlBtnPrimary, !canStart && styles.disabled]}
            accessibilityRole="button" accessibilityLabel="Find an introduction"
            onPress={onStart}
            disabled={!isSocketConnected || isSearching || !canStart}
          >
            <Text style={styles.icon}>{isSearching ? '…' : '▶'}</Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              style={[layout.controlBtn, myVibeSent && styles.vibeActive]}
              accessibilityRole="button" accessibilityLabel={canVibe ? "Choose Vibe" : "Complete the Vibe Room first"}
              onPress={onVibe}
              disabled={myVibeSent || !canVibe}
            >
              <Text style={styles.icon}>{myVibeSent ? '💚' : '✨'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Keep Exploring" style={layout.controlBtn} onPress={onNext}>
              <Text style={styles.icon}>⏭</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
      <View style={styles.safetyRow}>
        <TouchableOpacity accessibilityRole="button" onPress={onHelp} style={styles.safetyButton}><Text style={styles.safetyText}>Help</Text></TouchableOpacity>
        {hasPeer && <><TouchableOpacity accessibilityRole="button" accessibilityLabel="Report person" onPress={onReport} style={styles.safetyButton}><Text style={styles.safetyText}>Report</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" accessibilityLabel="Block person" onPress={onBlock} style={styles.safetyButton}><Text style={styles.safetyText}>Block</Text></TouchableOpacity></>}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Leave Vibe Room" onPress={onLeave} style={[styles.safetyButton, styles.leave]}><Text style={styles.safetyText}>Leave</Text></TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  safetyRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 6, paddingHorizontal: 8, width: '100%', maxWidth: 448 },
  safetyButton: { flex: 1, minHeight: 44, maxWidth: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: '#302440', borderRadius: 14 },
  leave: { backgroundColor: '#A62C3D' },
  safetyText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  active: { backgroundColor: 'rgba(255,255,255,0.35)' },
  vibeActive: { backgroundColor: colors.brandPurple },
  disabled: { opacity: 0.45 },
  vibeBanner: { color: colors.success, fontSize: 14, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  icon: { fontSize: 18 },
})
