import { View, TouchableOpacity, Text, StyleSheet } from 'react-native'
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
  isMuted,
  isCameraOff,
  myVibeSent,
  mutualVibe,
}: Props) {
  return (
    <View style={layout.controls} pointerEvents="box-none">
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
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Report person" style={layout.controlBtn} onPress={onReport}>
              <Text style={styles.icon}>🚩</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Block person" style={layout.controlBtn} onPress={onBlock}>
              <Text style={styles.icon}>⛔</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to Base" style={[layout.controlBtn, layout.controlBtnDanger]} onPress={onLeave}>
              <Text style={styles.icon}>✕</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  active: { backgroundColor: 'rgba(255,255,255,0.35)' },
  vibeActive: { backgroundColor: colors.brandPurple },
  disabled: { opacity: 0.45 },
  vibeBanner: { color: colors.success, fontSize: 14, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  icon: { fontSize: 18 },
})
