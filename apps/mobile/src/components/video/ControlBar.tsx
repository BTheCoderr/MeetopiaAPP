import { View, TouchableOpacity, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { layout } from './mobileLayout'
import { colors } from '@/theme/theme'

interface Props {
  hasPeer: boolean
  panel?: 'activity' | 'chat' | 'more' | null
  onToggleChat?: () => void
  onToggleMore?: () => void
  onCloseMore?: () => void
  unreadCount?: number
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
  panel, onToggleChat, onToggleMore, onCloseMore, unreadCount = 0,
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
  const action = (label: string, fn: () => void, active = false, danger = false, disabled = false) => <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={fn} style={[styles.action, active && styles.active, danger && styles.leave, disabled && styles.disabled]}><Text style={styles.actionText}>{label}</Text></TouchableOpacity>
  const menu = (label: string, fn: () => void, danger = false) => <TouchableOpacity key={label} accessibilityRole="button" onPress={() => {onCloseMore?.();fn()}} style={styles.menuItem}><Text style={[styles.actionText,danger && {color:'#ffabab'}]}>{label}</Text></TouchableOpacity>
  return <View style={[layout.controls,{bottom:Math.max(insets.bottom,12)}]} pointerEvents="box-none">
    {panel === 'more' && <View style={styles.menu}>
      <View style={styles.menuHeader}><Text style={styles.actionText}>Call options</Text>{menu('Close ×',()=>{})}</View>
      <View style={styles.menuGrid}>{menu('Flip camera',onFlipCamera)}{menu('Connection help',onHelp)}{hasPeer && menu('Keep exploring',onNext)}{hasPeer && menu('Report person',onReport,true)}{hasPeer && menu('Block person',onBlock,true)}</View>
    </View>}
    {hasPeer && canVibe && !myVibeSent && !panel && <TouchableOpacity style={styles.vibeButton} onPress={onVibe} accessibilityRole="button"><Text style={styles.actionText}>♥ Send a Vibe</Text></TouchableOpacity>}
    <View style={styles.row}>
      {action(isMuted?'Unmute':'Mute',onToggleMute,isMuted)}
      {action(isCameraOff?'Camera on':'Camera off',onToggleCamera,isCameraOff)}
      {!hasPeer && action(isSearching?'Searching…':'Find an introduction',onStart,false,false,!isSocketConnected||isSearching||!canStart)}
      {hasPeer && action(unreadCount?'Chat •':'Chat',()=>onToggleChat?.(),panel==='chat')}
      {action('More',()=>onToggleMore?.(),panel==='more')}
      {action('Leave',onLeave,false,true)}
    </View>
  </View>
}
const styles=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,padding:8,borderRadius:24,backgroundColor:'rgba(18,16,24,0.92)',maxWidth:500,width:'96%'},
  action:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:14,backgroundColor:'rgba(255,255,255,0.09)',paddingHorizontal:3},
  actionText:{color:'#fff',fontSize:12,fontWeight:'600',textAlign:'center'},
  active:{backgroundColor:'#6741C4'},leave:{backgroundColor:'#A62C3D'},disabled:{opacity:0.45},
  menu:{width:'94%',maxWidth:450,padding:12,marginBottom:8,borderRadius:18,backgroundColor:colors.bgElevated,borderWidth:1,borderColor:colors.borderStrong},
  menuHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  menuGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  menuItem:{minHeight:44,flexGrow:1,justifyContent:'center',paddingHorizontal:10,borderRadius:12,backgroundColor:colors.surface},
  vibeButton:{width:'94%',maxWidth:450,minHeight:44,marginBottom:6,borderRadius:16,backgroundColor:colors.brandPurple,alignItems:'center',justifyContent:'center'}
})
