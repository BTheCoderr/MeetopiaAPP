import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { VibeRoomState } from '@/types/vibeRoom'
import { colors, displayFamily, radius } from '@/theme/theme'

type Props = {
  room: VibeRoomState | null
  docked?: boolean
  expanded?: boolean
  onExpandedChange?: (expanded:boolean)=>void
  roomError?: string | null
  onAnswer: (choice: string) => void
  onNext: () => void
  onContribute: (choice: string) => void
  onApprove: () => void
}

export default function VibeRounds(props: Props) {
  if (!props.room || props.room.completed) return null
  return <RoomPanel key={props.room.sessionId} {...props} room={props.room} />
}

function RoomPanel({ room, roomError, onAnswer, onNext, onContribute, onApprove, docked, expanded: controlledExpanded, onExpandedChange }: Props & { room: VibeRoomState }) {
  const [localExpanded,setLocalExpanded] = useState(!docked)
  const expanded = controlledExpanded ?? localExpanded
  const setExpanded = (value:boolean) => {setLocalExpanded(value);onExpandedChange?.(value)}
  const {height}=useWindowDimensions()
  const insets=useSafeAreaInsets()
  const position=docked ? [styles.docked,{bottom:Math.max(insets.bottom,12)+78}] : styles.position
  if (!expanded) return <View style={position} pointerEvents="box-none"><Pressable accessibilityRole="button" onPress={() => setExpanded(true)} style={[styles.compact,docked && {alignSelf:'stretch',borderRadius:16,paddingVertical:10}]}><Text style={styles.kicker}>{room.themeTitle} · {room.index+1} of {room.total}</Text><Text style={styles.optionText}>{room.round?.title}  ⌃</Text></Pressable></View>
  const round = room.round
  const answerOptions = round?.options ?? []
  const labelFor = (id: string) => answerOptions.find(option => option.id === id)?.label || 'Answered'
  const bridge = room.bridge

  return <View style={position} pointerEvents="box-none">
    <View style={[styles.panel,docked && {maxHeight:Math.min(height*0.52,480),overflow:'hidden'}]}>
      <View style={[styles.panelHeader,{paddingHorizontal:14,borderBottomWidth:1,borderBottomColor:colors.border}]}><Text style={styles.kicker}>Vibe activities</Text><Pressable accessibilityRole="button" accessibilityLabel="Hide Vibe activities" onPress={() => setExpanded(false)} style={styles.hideButton}><Text style={styles.optionText}>Close ×</Text></Pressable></View>
    <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={styles.panelContent} nestedScrollEnabled>
      {roomError ? <Text accessibilityLiveRegion="polite" style={styles.hint}>{roomError}</Text> : null}
      <Text style={styles.kicker}>{room.themeTitle}  ·  {room.completed ? 'Shared' : `${room.index + 1} of ${room.total}`}</Text>
      {room.completed ? <>
        <Text style={styles.title}>You made something together.</Text>
        <Text style={styles.subtitle}>Both of you approved the same adventure. You can now privately choose Vibe. If it's mutual, your approved creation becomes part of your Connection.</Text>
      </> : <>
        <Text style={styles.title}>{round?.title}</Text>
        <Text style={styles.subtitle}>{round?.subtitle}</Text>
        <Text style={styles.prompt}>{round?.prompt}</Text>

        {bridge ? <>
          <Text style={styles.role}>Your contribution: {bridge.role === 'activity' ? 'the activity' : 'the setting'}</Text>
          <View style={styles.options}>{bridge.options.map(option =>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: bridge.myChoice === option.id }} key={option.id} disabled={bridge.myChoice === option.id} onPress={() => onContribute(option.id)} style={[styles.option, bridge.myChoice === option.id && styles.selected]}>
              <Text style={styles.optionText}>{bridge.myChoice === option.id ? '✓  ' : '+  '}{option.label}</Text>
            </Pressable>
          )}</View>
          {bridge.waitingForPartner && <Text style={styles.hint}>Your idea is private until both of you contribute.</Text>}
          {bridge.proposalLabels && <View style={styles.shared}>
            <Text style={styles.sharedLabel}>What you made together</Text>
            <Text style={styles.sharedHeading}>{bridge.proposalLabels.activity}</Text>
            <Text style={styles.sharedDescription}>{bridge.proposalLabels.setting}</Text>
            <Text style={styles.hint}>You may revise your contribution. Every change resets both approvals.</Text>
            <Pressable accessibilityRole="button" disabled={bridge.approved} style={[styles.next, bridge.approved && styles.disabled]} onPress={onApprove}>
              <Text style={styles.nextText}>{bridge.approved ? 'Approved · waiting for them…' : 'Approve & share if we both Vibe'}</Text>
            </Pressable>
            {bridge.otherApproved ? <Text style={styles.hint}>They approved this version. Your approval is still your choice.</Text> : null}
          </View>}
          {!bridge.myChoice && <Text style={styles.hint}>Choose one idea. Your partner contributes the other half.</Text>}
        </> : <>
          {answerOptions.length > 0 && <View style={styles.options}>
            {answerOptions.map(option => <Pressable key={option.id} disabled={room.myChoice !== null || room.revealed} accessibilityRole="button" accessibilityState={{ selected: room.myChoice === option.id }} style={[styles.option, room.myChoice === option.id && styles.selected]} onPress={() => onAnswer(option.id)}>
              <Text style={styles.optionText}>{option.label}</Text>
            </Pressable>)}
            {room.waitingForAnswer && <Text style={styles.hint}>Your choice stays private until both choose.</Text>}
            {room.revealed && room.reveal && <View style={styles.reveal}>
              <Text style={styles.sharedLabel}>The reveal</Text>
              {room.reveal.map(entry => <Text key={entry.label} style={styles.sharedDescription}>{entry.label}: {labelFor(entry.choice)}</Text>)}
            </View>}
          </View>}
          <Pressable accessibilityRole="button" disabled={room.ready || (answerOptions.length > 0 && !room.revealed)} style={[styles.next, (room.ready || (answerOptions.length > 0 && !room.revealed)) && styles.disabled]} onPress={onNext}>
            <Text style={styles.nextText}>{room.waitingForPartner ? 'Ready · waiting for them…' : room.index === 2 ? 'Create something together' : 'Ready for next round'}</Text>
          </Pressable>
        </>}
      </>}
    </ScrollView>
    </View>
  </View>
}

const styles = StyleSheet.create({
  docked: {position:'absolute',left:14,right:14,zIndex:39,maxWidth:450,alignSelf:'center'},
  position: { position: 'absolute', top: 94, left: 14, right: 14, bottom: 224, zIndex: 27 },
  panel: { backgroundColor: colors.bgElevated, borderColor: colors.borderStrong, borderWidth: 1, borderRadius: radius.lg, flexGrow: 0 },
  panelContent: { padding: 18 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hideButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  compact: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.borderStrong },
  kicker: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  title: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 26, fontWeight: '600', marginTop: 8 },
  subtitle: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 6 },
  prompt: { color: colors.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '600', marginTop: 12 },
  role: { color: colors.brandBlueLight, fontSize: 13, fontWeight: '600', marginTop: 14 },
  options: { gap: 8, marginTop: 12 },
  option: { borderRadius: radius.md, padding: 12, minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  selected: { borderColor: colors.brandBlueLight, backgroundColor: colors.surfaceStrong },
  optionText: { fontWeight: '600', color: colors.textPrimary, fontSize: 15 },
  hint: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 8 },
  reveal: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 10 },
  shared: { backgroundColor: colors.surface, borderColor: colors.borderStrong, borderWidth: 1, borderRadius: radius.md, marginTop: 14, padding: 14 },
  sharedLabel: { color: colors.brandBlueLight, fontWeight: '600', fontSize: 13 },
  sharedHeading: { fontFamily: displayFamily, color: colors.textPrimary, fontWeight: '600', fontSize: 20, marginTop: 6 },
  sharedDescription: { color: colors.textPrimary, fontSize: 15, marginTop: 6 },
  next: { backgroundColor: colors.brandPurple, minHeight: 48, padding: 14, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  disabled: { opacity: 0.55 },
  nextText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
})
