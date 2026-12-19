import { useEffect, useState } from 'react'
import { View, Text, StyleSheet, Alert, Pressable } from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import ConnectionHelp from '@/components/video/ConnectionHelp'
import VideoStage from '@/components/video/VideoStage'
import MessageBar from '@/components/video/MessageBar'
import ControlBar from '@/components/video/ControlBar'
import ChemistryTimer from '@/components/video/ChemistryTimer'
import VibeRounds from '@/components/video/VibeRounds'
import ReportModal, { type ReportCategory } from '@/components/safety/ReportModal'
import { layout } from '@/components/video/mobileLayout'
import { colors, displayFamily, radius } from '@/theme/theme'
import { useMobileMedia } from '@/hooks/useMobileMedia'
import { useMobilePeerConnection } from '@/hooks/useMobilePeerConnection'
import { useCurrentMeetopiaSignaling } from '@/hooks/useCurrentMeetopiaSignaling'
import { useMobileVideoChatMessages } from '@/hooks/useMobileVideoChatMessages'
import { usePersistentInCallMessages } from '@/hooks/usePersistentInCallMessages'
import { currentProduct } from '@/lib/currentProduct'
import { accountStatus, isAuthFailure } from '@/lib/auth'
import { invalidateAuthenticatedSocket } from '@/lib/socket'
import { useMobileEdgeRoute } from '@/lib/edgeClient'
import EdgePilotScreen from '../edge-pilot'
import Brandmark from '@/components/ui/Brandmark'
import { isVibeThemeId } from '@/types/vibeThemes'

export default function VideoChatScreen() {
  const edgeRoute=useMobileEdgeRoute()
  const router = useRouter()
  const params = useLocalSearchParams<{ themeId?: string | string[]; connectionId?: string | string[]; incomingCallId?: string | string[]; transport?: string | string[] }>()
  const selectedTheme = Array.isArray(params.themeId) ? params.themeId[0] : params.themeId
  const directCall = Boolean(params.connectionId || params.incomingCallId)
  const [access, setAccess] = useState<'checking' | 'allowed' | 'error'>('checking')
  const [accessError, setAccessError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void accountStatus().then(async ({ adultConfirmed }) => {
      if (!active) return
      if (!adultConfirmed) { router.replace('/onboarding/age-gate'); return }
      const passport = await currentProduct.passport.get()
      if (!active) return
      if (!passport.complete) { router.replace('/onboarding/passport'); return }
      if (!directCall && !isVibeThemeId(selectedTheme)) { router.replace('/sessions'); return }
      setAccess('allowed')
    }).catch(cause => {
      if (!active) return
      if (isAuthFailure(cause)) router.replace('/auth/signin')
      else {
        setAccessError(cause instanceof Error ? cause.message : 'Could not verify your account.')
        setAccess('error')
      }
    })
    return () => { active = false }
  }, [router, attempt, directCall, selectedTheme])
  if (access !== 'allowed') return <View style={layout.root}>
    <View style={styles.accessGate}>
      <Text style={styles.accessText}>{accessError || 'Checking Meetopia account…'}</Text>
      {access === 'error' ? <Pressable onPress={() => { setAccess('checking'); setAccessError(null); setAttempt(n => n + 1) }}><Text style={styles.accessRetry}>Retry</Text></Pressable> : null}
    </View>
  </View>
  const requiresEdge=params.transport==='edge'
  if(edgeRoute==='checking'||edgeRoute==='unavailable'||(requiresEdge&&edgeRoute!=='edge'))return <View style={layout.root}><View style={styles.accessGate}><Brandmark size={84}/><Text style={styles.accessText}>{edgeRoute==='checking'?'Checking video access…':'Video is temporarily unavailable.'}</Text><Pressable onPress={()=>router.replace('/sessions')}><Text style={styles.accessRetry}>Return to sessions</Text></Pressable></View></View>
  return edgeRoute==='edge'?<EdgePilotScreen/>:<LiveVideoScreen />
}

function LiveVideoScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ themeId?: string | string[]; connectionId?: string | string[]; incomingCallId?: string | string[] }>()
  const themeCandidate = Array.isArray(params.themeId) ? params.themeId[0] : params.themeId
  const themeId = isVibeThemeId(themeCandidate) ? themeCandidate : null
  const connectionId = Array.isArray(params.connectionId) ? params.connectionId[0] : params.connectionId
  const incomingCallId = Array.isArray(params.incomingCallId) ? params.incomingCallId[0] : params.incomingCallId
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [panel, setPanel] = useState<'activity' | 'chat' | 'more' | null>(null)
  const [dismissedError, setDismissedError] = useState<string | null>(null)
  const [seenMessageCount, setSeenMessageCount] = useState(0)
  const togglePanel = (next: 'activity' | 'chat' | 'more') => setPanel(current => current === next ? null : next)
  const [helpOpen, setHelpOpen] = useState(false)
  const [dismissedConnectionId, setDismissedConnectionId] = useState<string | null>(null)
  const { stream, error: mediaError } = useMobileMedia()
  const { peerConnection, restartConnection } = useMobilePeerConnection(stream)
  const chat = useCurrentMeetopiaSignaling({ stream, peerConnection, restartConnection, themeId, directConnectionId: connectionId || null, incomingCallId: incomingCallId || null })
  const activeConnectionId = chat.mutualVibe?.saved ? chat.mutualVibe.connectionId : connectionId || null
  const persistentMessages = usePersistentInCallMessages({ socket: chat.socket, connectionId: activeConnectionId })
  const chemistryMessages = useMobileVideoChatMessages({ socket: chat.socket, currentPeer: chat.peerId, enabled: !activeConnectionId })
  const messages = activeConnectionId ? persistentMessages.messages : chemistryMessages.messages
  const draft = activeConnectionId ? persistentMessages.newMessage : chemistryMessages.newMessage
  const onDraftChange = activeConnectionId ? persistentMessages.handleMessageChange : chemistryMessages.handleMessageChange
  const isPeerTyping = activeConnectionId ? persistentMessages.isPeerTyping : chemistryMessages.isPeerTyping
  const sendMessage = () => {
    if (activeConnectionId) void persistentMessages.handleSendMessage()
    else chemistryMessages.handleSendMessage()
  }

  const currentError = mediaError || chat.error || persistentMessages.error || (!activeConnectionId && chemistryMessages.error) || null
  // Reset local UI state during render when its owning peer/error changes.
  // No synchronous state updates inside effects; no extra render loops.
  const [previousPeer, setPreviousPeer] = useState(chat.peerId)
  const [previousError, setPreviousError] = useState(currentError)
  const incomingCount = messages.filter(m => m.sender === 'peer').length
  if (previousPeer !== chat.peerId) {
    setPreviousPeer(chat.peerId)
    setPanel(null)
    setSeenMessageCount(0)
  } else if (panel === 'chat' && seenMessageCount !== incomingCount) {
    setSeenMessageCount(incomingCount)
  }
  if (previousError !== currentError) {
    setPreviousError(currentError)
    setDismissedError(null)
  }
  if (chat.room?.completed && panel === 'activity') setPanel(null)

  const connecting = Boolean(chat.peerId) && !chat.peerConnected
  const showPreparing = chat.searching || connecting

  const toggleMute = () => {
    if (!stream) return
    const next = !isMuted
    stream.getAudioTracks().forEach((t) => { t.enabled = !next })
    setIsMuted(next); chat.streamState('audio', !next)
  }
  const toggleCamera = () => {
    if (!stream) return
    const next = !isCameraOff
    stream.getVideoTracks().forEach((t) => { t.enabled = !next })
    setIsCameraOff(next); chat.streamState('video', !next)
  }
  const flipCamera = () => {
    const track = stream?.getVideoTracks()[0] as { _switchCamera?: () => void } | undefined
    if (isCameraOff || !track?._switchCamera) {
      Alert.alert('Camera unavailable', 'Turn on your camera before switching views.')
      return
    }
    try { track._switchCamera() }
    catch { Alert.alert('Could not switch camera', 'Please try again.') }
  }
  const handleBlock = () => {
    if (!chat.peerUserId) return
    Alert.alert('Block this person?', "You won't be matched with them again.", [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: async () => { try { await currentProduct.blocks.block(chat.peerUserId!); chat.socket?.emit('block-user', { to: chat.peerId }); chat.next() } catch (e) { Alert.alert('Could not block', e instanceof Error ? e.message : 'Please try again.') } } }])
  }
  const onReportSubmit = async (category: ReportCategory) => {
    if (!chat.peerUserId) return
    try { await currentProduct.reports.create(chat.peerUserId, String(category)); Alert.alert('Report received', 'Thank you for helping keep Meetopia safe.') } catch (e) { Alert.alert('Could not report', e instanceof Error ? e.message : 'Please try again.') }
  }
  const leave = () => { chat.leave(); invalidateAuthenticatedSocket(); router.replace('/') }
  const showVibeSuccess = Boolean(chat.mutualVibe?.saved && chat.mutualVibe.connectionId !== dismissedConnectionId)

  return <View style={layout.root}>
    <VideoStage localStream={stream} remoteStream={chat.remoteStream} isPeerConnected={chat.peerConnected} isSearching={chat.searching} hasPeer={Boolean(chat.peerId)} isCameraOff={isCameraOff} remoteCameraOff={chat.remoteCameraOff} remoteMicOff={chat.remoteMicOff} hideConnectingOverlay />
    <SafeAreaView style={styles.header} edges={['top']} pointerEvents="box-none"><View style={styles.headerRow}><Pressable accessibilityRole="button" accessibilityLabel="Leave Vibe Room" onPress={leave} hitSlop={10} style={styles.backBtn}><Text style={styles.back}>‹</Text></Pressable><View style={styles.headerCenter}><Text style={styles.title}>Vibe Room</Text><ChemistryTimer active={Boolean(chat.peerId) && chat.peerConnected} />{chat.callStatus ? <Text style={styles.callStatus}>{chat.callStatus}</Text> : null}</View><Pressable accessibilityRole="button" accessibilityLabel="Connection troubleshooting" onPress={() => setHelpOpen(true)} style={styles.statusWrap}><Text style={styles.helpLabel}>?</Text><Text style={[styles.status, chat.connected ? styles.online : styles.offline]}>●</Text></Pressable></View></SafeAreaView>
    {showPreparing && <View style={styles.preparing} pointerEvents="none"><Text style={styles.preparingText}>{chat.callStatus || 'Preparing your Vibe Room…'}</Text></View>}
    {panel !== 'chat' && panel !== 'more' && <VibeRounds room={chat.room} roomError={chat.roomError} onAnswer={chat.answerRound} onNext={chat.nextRound} onContribute={chat.contribute} onApprove={chat.approveCreation} docked expanded={panel === 'activity'} onExpandedChange={value => setPanel(value ? 'activity' : null)} />}
    {chat.introduction && <View style={styles.introOverlay}>
      <View style={styles.introCard}>
        <Text style={styles.introEyebrow}>Introduction</Text>
        <Text style={styles.introHeading}>Common ground. Real chemistry.</Text>
        <Text style={styles.introName}>{chat.introduction.themeTitle}: Meet {chat.introduction.person.displayName}</Text>
        <Text style={styles.introDescription}>You both chose to explore these interests:</Text>
        <View style={styles.sharedChips}>{chat.introduction.person.sharedInterests.map(interest => <View key={interest} style={styles.sharedChip}><Text style={styles.sharedText}>{interest}</Text></View>)}</View>
        <Text style={styles.introDescription}>Their conversation style: {chat.introduction.person.conversationStyle}.</Text>
        <Text style={styles.introNote}>Video only starts after you BOTH agree. Either person can decline without starting a call.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Accept this introduction" disabled={chat.introduction.accepted} style={[styles.acceptButton, chat.introduction.accepted && styles.acceptWaiting]} onPress={chat.acceptIntroduction}>
          <Text style={styles.acceptText}>{chat.introduction.accepted ? 'Accepted · waiting for them…' : 'Meet in the Vibe Room'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={chat.declineIntroduction} style={styles.declineButton}><Text style={styles.declineText}>Not this introduction</Text></Pressable>
      </View>
    </View>}
    {currentError && currentError !== dismissedError && <View style={styles.errorBanner}><Text accessibilityLiveRegion="polite" style={styles.errorText}>{currentError}</Text><View style={{flexDirection:'row',alignItems:'center',gap:16}}><Pressable accessibilityRole="button" onPress={() => setHelpOpen(true)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: '#fff', textDecorationLine: 'underline', fontWeight: '600' }}>Help</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={() => setDismissedError(currentError)} style={{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={{color:'#fff',fontSize:22}}>×</Text></Pressable></View></View>}
    {showVibeSuccess && <View style={styles.vibeOverlay}><View style={styles.vibeCard}><Text style={styles.vibeEmoji}>✨</Text><Text style={styles.vibeTitle}>It&apos;s a Vibe</Text><Text style={styles.vibeSub}>You both chose Vibe. This is now a Connection.</Text><Pressable style={styles.vibePrimary} onPress={() => setDismissedConnectionId(chat.mutualVibe?.connectionId || null)}><Text style={styles.vibePrimaryText}>Keep Talking</Text></Pressable><Pressable style={styles.vibeSecondary} onPress={() => router.replace(`/connections/${chat.mutualVibe!.connectionId}`)}><Text style={styles.vibeSecondaryText}>Open Connection</Text></Pressable></View></View>}
    {chat.peerId && panel === 'chat' && <MessageBar messages={messages} value={draft} onChange={onDraftChange} onSend={sendMessage} disabled={!chat.peerId || persistentMessages.sending} isPeerTyping={isPeerTyping} onClose={() => setPanel(null)} />}
    <ControlBar panel={panel} onToggleChat={() => togglePanel('chat')} onToggleMore={() => togglePanel('more')} onCloseMore={() => setPanel(null)} unreadCount={panel === 'chat' ? 0 : Math.max(0,messages.filter(m => m.sender === 'peer').length-seenMessageCount)} hasPeer={Boolean(chat.peerId)} isSearching={chat.searching} isSocketConnected={chat.connected} canStart={Boolean(stream && peerConnection && peerConnection.connectionState !== 'closed' && peerConnection.signalingState !== 'closed')} onStart={chat.start} onNext={chat.next} onLeave={leave} onToggleMute={toggleMute} onToggleCamera={toggleCamera} onFlipCamera={flipCamera} onVibe={chat.vibe} canVibe={chat.room?.completed === true} onReport={() => setReportOpen(true)} onBlock={handleBlock} onHelp={() => setHelpOpen(true)} isMuted={isMuted} isCameraOff={isCameraOff} myVibeSent={chat.hasVibed} mutualVibe={Boolean(chat.mutualVibe?.saved)} />
    <ConnectionHelp visible={helpOpen} onClose={() => setHelpOpen(false)} mediaReady={Boolean(stream)} signalingReady={chat.connected} />
    <ReportModal visible={reportOpen} onClose={() => setReportOpen(false)} onSubmit={(category) => void onReportSubmit(category)} />
  </View>
}

const styles = StyleSheet.create({
  helpLabel: { color: '#fff', fontSize: 23, fontWeight: '600' },
  introOverlay: { ...StyleSheet.absoluteFill, zIndex: 42, backgroundColor: 'rgba(3, 4, 16, 0.96)', justifyContent: 'center', padding: 22 },
  introCard: { backgroundColor: colors.bgElevated, borderColor: colors.borderStrong, borderWidth: 1, borderRadius: radius.lg, padding: 24 },
  introEyebrow: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  introHeading: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 32, fontWeight: '600', marginTop: 8, lineHeight: 36 },
  introName: { color: colors.brandBlueLight, fontSize: 18, fontWeight: '600', marginTop: 20 },
  introDescription: { color: colors.textSecondary, fontSize: 15, marginTop: 12, lineHeight: 22 },
  sharedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  sharedChip: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, borderColor: colors.borderStrong, borderWidth: 1 },
  sharedText: { color: colors.textPrimary, fontWeight: '600', textTransform: 'capitalize' },
  introNote: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 22 },
  acceptButton: { backgroundColor: colors.brandPurple, minHeight: 48, padding: 14, borderRadius: radius.md, marginTop: 22, alignItems: 'center', justifyContent: 'center' },
  acceptWaiting: { opacity: 0.65 },
  acceptText: { color: colors.textPrimary, fontWeight: '600', fontSize: 16 },
  declineButton: { minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center' },
  declineText: { color: colors.textSecondary, fontWeight: '600' },
  accessGate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  accessText: { color: '#fff', fontSize: 16, textAlign: 'center' },
  accessRetry: { color: colors.brandBlueLight, fontSize: 16, fontWeight: '700', marginTop: 20 },
  header: { ...layout.header }, headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }, backBtn: { width: 40, height: 40, alignItems: 'flex-start', justifyContent: 'center' }, back: { color: '#fff', fontSize: 34, fontWeight: '300', lineHeight: 34 }, headerCenter: { flex: 1, alignItems: 'center' }, title: { color: '#fff', fontSize: 17, fontWeight: '700' }, callStatus: { color: colors.brandBlueLight, fontSize: 12, marginTop: 3 }, statusWrap: { width: 40, alignItems: 'flex-end', paddingTop: 6 }, status: { fontSize: 12 }, online: { color: colors.success }, offline: { color: colors.danger }, preparing: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', zIndex: 20 }, preparingText: { color: 'rgba(255,255,255,0.85)', fontSize: 15 }, errorBanner: { position: 'absolute', top: 150, left: 16, right: 16, backgroundColor: 'rgba(127,29,29,0.92)', padding: 12, borderRadius: 10, zIndex: 50 }, errorText: { color: '#fff', fontSize: 13 }, vibeOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: 24 }, vibeCard: { width: '100%', maxWidth: 360, backgroundColor: colors.bgElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderStrong, padding: 28, alignItems: 'center' }, vibeEmoji: { fontSize: 36 }, vibeTitle: { fontFamily: displayFamily, color: colors.textPrimary, fontSize: 32, fontWeight: '600', marginTop: 8 }, vibeSub: { color: colors.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 22 }, vibePrimary: { width: '100%', backgroundColor: colors.brandPurple, borderRadius: radius.md, minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center', marginTop: 22 }, vibePrimaryText: { color: colors.textPrimary, fontWeight: '600', fontSize: 16 }, vibeSecondary: { width: '100%', minHeight: 48, padding: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 }, vibeSecondaryText: { color: colors.brandBlueLight, fontWeight: '600' },
})
