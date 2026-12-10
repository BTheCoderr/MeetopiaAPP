import { useRef, type ComponentRef } from 'react'
import { View, TextInput, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { layout } from './mobileLayout'
import type { ChatMessage } from '@/types/videoChat'
import { colors } from '@/theme/theme'

interface Props {
  messages: ChatMessage[]
  value: string
  onChange: (text: string) => void
  onSend: () => void
  disabled?: boolean
  isPeerTyping?: boolean
  onClose?: () => void
}

export default function MessageBar({
  messages,
  value,
  onChange,
  onSend,
  disabled,
  isPeerTyping,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets()
  const recent = messages.slice(-50)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)

  return (
    <View style={[layout.messagePill, { bottom: Math.max(insets.bottom, 12) + 78,backgroundColor:colors.bgElevated,borderRadius:20,padding:12,borderWidth:1,borderColor:colors.borderStrong }]} pointerEvents="auto">
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={styles.bubbleText}>Chat</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close chat" onPress={onClose} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Text style={styles.bubbleText}>×</Text></TouchableOpacity></View>
      {(recent.length > 0 || isPeerTyping) && (
        <ScrollView style={{maxHeight:180}} contentContainerStyle={styles.bubbles} ref={scrollRef} onContentSizeChange={()=>scrollRef.current?.scrollToEnd({animated:false})}>
          {recent.map(m => (
            <View
              key={m.id}
              style={[styles.bubble, m.sender === 'me' ? styles.bubbleMe : styles.bubblePeer]}
            >
              <Text style={styles.bubbleText}>{m.text}</Text>
            </View>
          ))}
          {isPeerTyping && <Text style={styles.typing}>typing…</Text>}
        </ScrollView>
      )}
      <View style={styles.pill}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChange}
          placeholder={disabled ? 'Connect to chat…' : 'Type a message…'}
          placeholderTextColor="rgba(255,255,255,0.45)"
          editable={!disabled}
        />
        <TouchableOpacity
          onPress={onSend}
          disabled={disabled || !value.trim()}
          style={[styles.send, !value.trim() && styles.sendDisabled]}
        >
          <Text style={styles.sendText}>↑</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bubbles: { marginBottom: 8, gap: 4 },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: colors.brandPurple },
  bubblePeer: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border },
  bubbleText: { color: '#fff', fontSize: 15 },
  typing: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(28,28,30,0.72)',
    borderRadius: 999,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  input: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 4 },
  send: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.brandPurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { backgroundColor: 'rgba(255,255,255,0.08)' },
  sendText: { color: '#fff', fontWeight: '600' },
})
