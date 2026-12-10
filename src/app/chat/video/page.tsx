'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import Link from 'next/link'
import { usePeerConnection } from '@/hooks/usePeerConnection'
import { useReporting } from '@/hooks/useReporting'
import { useVideoChatState } from '@/hooks/useVideoChatState'
import { useVideoChatSocket } from '@/hooks/useVideoChatSocket'
import { useLocalMediaStream } from '@/hooks/useLocalMediaStream'
import { useMediaControls } from '@/hooks/useMediaControls'
import { useVideoChatMessages } from '@/hooks/useVideoChatMessages'
import VideoChatHeader from '@/components/video-chat/VideoChatHeader'
import ControlBar from '@/components/video-chat/ControlBar'
import VideoStage from '@/components/video-chat/VideoStage'
import ChatPanel from '@/components/video-chat/ChatPanel'
import VibeRounds from '@/components/video-chat/VibeRounds'
import VideoChatModals from '@/components/video-chat/VideoChatModals'
import { videoChatLayout } from '@/components/video-chat/videoChatLayout'
import { isVibeThemeId, type VibeThemeId } from '@/lib/vibeThemes'
import { useRouter } from 'next/navigation'
import { useWebEdgeRoute } from '@/lib/edgeClient'
import EdgePilotPage from '../../edge-pilot/page'
import Logo from '@/components/Logo'

export default function VideoChatPage() {
  const route=useWebEdgeRoute()
  const [requiresEdge,setRequiresEdge]=useState<boolean|null>(null)
  useEffect(()=>{setRequiresEdge(new URLSearchParams(window.location.search).get('transport')==='edge')},[])
  if(requiresEdge===null||route==='checking'||route==='unavailable'||(requiresEdge&&route!=='edge'))return <main className="min-h-screen bg-night text-white grid place-content-center text-center p-6"><Logo stacked tone="night"/><p role="status" className="mt-6">{requiresEdge===null||route==='checking'?'Checking your account…':'Video is temporarily unavailable.'}</p><Link className="mt-4 underline" href="/sessions">Return to Vibe Sessions</Link></main>
  return route==='edge'?<EdgePilotPage/>:<LegacyVideoChatPage/>
}

function LegacyVideoChatPage() {
  const router = useRouter()
  const state = useVideoChatState()
  const [panel, setPanel] = useState<'activity' | 'chat' | 'more' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dismissedError, setDismissedError] = useState<string | null>(null)
  const togglePanel = (next: 'activity' | 'chat' | 'more') => setPanel(current => current === next ? null : next)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])
  const [themeId, setThemeId] = useState<VibeThemeId | null>(null)
  const [directConnectionId, setDirectConnectionId] = useState<string | null>(null)
  const [incomingCallId, setIncomingCallId] = useState<string | null>(null)
  const localVideoRef = useRef<HTMLVideoElement>(null)
  const localPipVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)

  const { stream } = useLocalMediaStream(localVideoRef, state.setError)
  const { peerConnection, restartConnection } = usePeerConnection(stream)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setDirectConnectionId(params.get('connection'))
    setIncomingCallId(params.get('incomingCall'))
    const value = params.get('themeId')
    if (isVibeThemeId(value)) setThemeId(value)
    else if (!params.get('connection') && !params.get('incomingCall')) router.replace('/sessions')
  }, [router])

  const chat = useVideoChatSocket({
    stream,
    peerConnection,
    restartConnection,
    buttonCooldown: state.buttonCooldown,
    setIsSearching: state.setIsSearching,
    setError: state.setError,
    startCooldown: state.startCooldown,
    setBandwidthQuality: state.setBandwidthQuality,
    isAdaptiveQuality: state.isAdaptiveQuality,
    directConnectionId,
    incomingCallId,
    themeId,
  })

  const media = useMediaControls({
    stream,
    peerConnection,
    currentPeer: chat.currentPeer,
    socket: chat.socket,
    remoteVideoRef,
    bandwidthQuality: state.bandwidthQuality,
    isAdaptiveQuality: state.isAdaptiveQuality,
    onError: setNotice,
  })

  const messages = useVideoChatMessages({
    socket: chat.socket,
    currentPeer: chat.currentPeer,
    chatOpen: panel === 'chat',
  })

  const { isReportModalOpen, handleReport, openReportModal, closeReportModal } = useReporting()
  const connectionError = state.error || messages.error
  useEffect(() => { setDismissedError(null) }, [connectionError])
  useEffect(() => { setPanel(null); setNotice(null) }, [chat.currentPeer])
  useEffect(() => { if (chat.room?.completed) setPanel(current => current === 'activity' ? null : current) }, [chat.room?.completed])

  useEffect(() => {
    document.body.classList.add('overflow-hidden', 'video-chat-active')
    return () => {
      document.body.classList.remove('overflow-hidden', 'video-chat-active')
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const heartbeat = async () => {
      try {
        await fetch('/api/presence/heartbeat', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          keepalive: true,
        })
      } catch {
        // Live socket presence remains authoritative while the call is open.
      }
    }

    void heartbeat()
    const interval = window.setInterval(() => {
      if (!cancelled) void heartbeat()
    }, 45_000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
      void fetch('/api/presence/heartbeat', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
      }).catch(() => undefined)
    }
  }, [])

  const handleToggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null
      webkitExitFullscreen?: () => Promise<void> | void
    }
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void
    }

    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen()
        else await doc.webkitExitFullscreen?.()
        return
      }

      if (root.requestFullscreen) {
        await root.requestFullscreen()
        return
      }

      if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen()
        return
      }

      setNotice('For true full-screen on iPhone, add Meetopia to your Home Screen and open it from there.')
    } catch (error) {
      console.error('Fullscreen request failed:', error)
      setNotice('Full-screen mode is not available in this browser. Add Meetopia to your Home Screen for the FaceTime-style view.')
    }
  }, [state.setError])

  useEffect(() => {
    if (chat.currentPeer) state.showControlsTemporarily()
    else state.showControls()
  }, [chat.currentPeer, state.showControls, state.showControlsTemporarily])

  const handleNextPerson = useCallback(() => {
    chat.handleNextPerson()
  }, [chat])

  const handleSubmitLegacyReport = useCallback(async () => {
    if (!state.reportReason || !chat.currentPeerUserId || state.isReporting) return
    state.setIsReporting(true)
    try {
      const result = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportedUserId: chat.currentPeerUserId, reason: state.reportReason }),
      })
      if (!result.ok) throw new Error('Report could not be saved.')
      state.setReportSuccess(true)
      setTimeout(() => {
        state.setShowReportPanel(false)
        state.setReportSuccess(false)
        state.setReportReason('')
        handleNextPerson()
      }, 2000)
    } catch {
      alert('Your report could not be submitted. Please retry or contact support.')
    } finally {
      state.setIsReporting(false)
    }
  }, [state, chat.currentPeerUserId, handleNextPerson])

  const handleReportExplicit = useCallback(() => {
    state.setHasExplicitContent(true)
    chat.reportExplicitContent()
    alert(
      'Potentially inappropriate content detected. The video has been blurred for your safety. You can unblur it or find a new chat partner.'
    )
    state.toggleBlurRemoteVideo()
  }, [state, chat])

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault()
        // Space never skips someone mid-session: leaving a shared Vibe Room
        // should always be a deliberate button press, not a stray keystroke.
        if (!chat.currentPeer) chat.handleStartChat()
      }
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault()
        chat.handleLeaveChat()
      }
      if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault()
        media.toggleLocalMute()
      }
      if (e.code === 'KeyV' && !e.repeat) {
        e.preventDefault()
        media.toggleLocalCamera()
      }
      if (e.code === 'KeyC' && !e.repeat) {
        e.preventDefault()
        if (chat.currentPeer) setPanel('chat')
      }
      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault()
        state.setShowKeyboardHelp(prev => !prev)
      }
      if (e.key === '?' && !e.repeat) {
        e.preventDefault()
        state.setShowTroubleshooting(true)
      }
    }
    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [chat, media, state, handleNextPerson])

  return (
    <div className={videoChatLayout.root}>
      <VideoChatHeader
        isDarkTheme={state.isDarkTheme}
        setIsDarkTheme={state.setIsDarkTheme}
        areControlsVisible={state.areControlsVisible}
        isPeerConnected={chat.isPeerConnected}
        isSearching={state.isSearching}
        hasPeer={Boolean(chat.currentPeer)}
        isSocketConnected={chat.isSocketConnected}
        isMenuOpen={state.isMenuOpen}
        setIsMenuOpen={state.setIsMenuOpen}
      />




      {chat.introduction && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#090718]/95 p-5 text-white">
          <div className="w-full max-w-md bg-night-raised p-8">
            <p className="text-sm text-white/60">Introduction</p>
            <h2 className="font-display mt-3 text-4xl tracking-[-0.03em]">Common ground.</h2>
            <p className="mt-6 text-lg text-white/90">{chat.introduction.themeTitle}: Meet {chat.introduction.person.displayName}</p>
            <p className="mt-4 text-sm text-white/60">You share these interests:</p>
            <div className="mt-3 flex flex-wrap gap-2">{chat.introduction.person.sharedInterests.map(interest => <span key={interest} className="border border-white/20 px-3 py-2 text-sm capitalize">{interest}</span>)}</div>
            <p className="mt-5 text-sm text-white/70">Their conversation style: {chat.introduction.person.conversationStyle}.</p>
            <p className="mt-5 text-sm text-white/50">Your camera will only connect after you both agree to meet. Either person may decline.</p>
            <button type="button" disabled={chat.introduction.accepted} onClick={chat.acceptIntroduction} className="btn mt-7 w-full">{chat.introduction.accepted ? 'Accepted · waiting for them…' : 'Meet in the Vibe Room'}</button>
            <button type="button" onClick={chat.declineIntroduction} className="mt-3 min-h-12 w-full border border-white/20 p-4 font-medium">Not this introduction</button>
          </div>
        </div>
      )}
      {chat.callStatus && !state.error && !messages.error && (
        <div className="absolute top-[calc(4.25rem+env(safe-area-inset-top))] left-1/2 z-20 w-full max-w-md -translate-x-1/2 px-4">
          <div className="rounded-2xl bg-black/65 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg backdrop-blur-md">
            {chat.callStatus}
          </div>
        </div>
      )}

      {(notice || (connectionError && dismissedError !== connectionError)) && (
        <div className="absolute top-[calc(4.25rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[34] max-w-md w-full px-4">
          <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-night-raised/95 border border-white/15 shadow-lg text-white text-sm">
            <span role={notice ? 'status' : 'alert'} className="flex-1">{notice || connectionError}</span>
            {!notice && <button onClick={() => state.setShowTroubleshooting(true)} className="shrink-0 text-violet-200 underline">Help</button>}
            <button type="button" aria-label="Dismiss notification" className="shrink-0 min-w-10 min-h-10 text-xl" onClick={() => notice ? setNotice(null) : setDismissedError(connectionError)}>×</button>
          </div>
        </div>
      )}

      <VideoStage
        isDarkTheme={state.isDarkTheme}
        isClient={state.isClient}
        isSearching={state.isSearching}
        hasPeer={Boolean(chat.currentPeer)}
        localStream={stream}
        remoteStream={chat.remoteStream}
        blurRemoteVideo={state.blurRemoteVideo}
        isPeerConnected={chat.isPeerConnected}
        bandwidthQuality={state.bandwidthQuality}
        isRemoteCameraOff={chat.isRemoteCameraOff}
        isRemoteAudioOff={chat.isRemoteAudioOff}
        areControlsVisible={state.areControlsVisible}
        isCameraOff={media.isCameraOff}
        remoteVideoRef={remoteVideoRef}
        localVideoRef={localVideoRef}
        pipProps={{
          localVideoRef: localPipVideoRef,
          areControlsVisible: state.areControlsVisible,
          isCameraOff: media.isCameraOff,
        }}
        onToggleBlur={state.toggleBlurRemoteVideo}
        onReportExplicit={handleReportExplicit}
        compactControls
        onControlsActivity={state.showControlsTemporarily}
        onToggleControls={state.toggleControlsVisibility}
      />

      <div data-call-layout="video-first-v1" className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-2 px-3 pointer-events-none">
      {chat.room && !chat.room.completed && panel !== 'chat' && panel !== 'more' && <VibeRounds room={chat.room} roomError={chat.roomError} onAnswer={chat.answerRound} onNext={chat.nextRound} onContribute={chat.contribute} onApprove={chat.approveCreation} docked expanded={panel === 'activity'} onExpandedChange={value => setPanel(value ? 'activity' : null)} />}
      {chat.currentPeer && panel === 'chat' && <ChatPanel
        isChatOpen={true}
        onClose={() => setPanel(null)}
        isDarkTheme={state.isDarkTheme}
        hasPeer={Boolean(chat.currentPeer)}
        updatedMessages={messages.updatedMessages}
        newMessage={messages.newMessage}
        isPeerTyping={messages.isPeerTyping}
        markAllAsRead={messages.markAllAsRead}
        handleMessageChange={messages.handleMessageChange}
        handleSendMessage={messages.handleSendMessage}
        onFocus={state.showControls}
      />}
      <ControlBar
        // Never auto-hide the controls while a Vibe decision is pending.
        areControlsVisible={true}
        panel={panel}
        onToggleChat={() => togglePanel('chat')}
        onToggleMore={() => togglePanel('more')}
        onCloseMore={() => setPanel(null)}
        unreadCount={panel === 'chat' ? 0 : messages.updatedMessages.filter(m => m.sender === 'peer' && !m.read).length}
        onToggleBlur={state.toggleBlurRemoteVideo}
        blurRemoteVideo={state.blurRemoteVideo}
        isSocketConnected={chat.isSocketConnected}
        isSearching={state.isSearching}
        buttonCooldown={state.buttonCooldown}
        hasPeer={Boolean(chat.currentPeer)}
        hasVibed={chat.hasVibed}
        canVibe={chat.room?.completed === true}
        isMuted={media.isMuted}
        isCameraOff={media.isCameraOff}
        isScreenSharing={media.isScreenSharing}
        canScreenShare={media.canScreenShare}
        onStartChat={chat.handleStartChat}
        onCancelSearch={chat.handleCancelSearch}
        onNextPerson={handleNextPerson}
        onVibe={chat.handleVibe}
        onBlock={chat.handleBlock}
        onLeaveChat={chat.handleLeaveChat}
        onToggleMute={media.toggleLocalMute}
        onToggleCamera={media.toggleLocalCamera}
        onSwitchCamera={media.switchCamera}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleScreenShare={media.toggleScreenShare}
        onOpenTroubleshooting={() => state.setShowTroubleshooting(true)}
        onOpenReport={() => openReportModal(chat.currentPeerUserId || '')}
        onControlsActivity={chat.currentPeer ? state.showControlsTemporarily : state.showControls}
      />
      </div>

      {chat.mutualVibe && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-md px-4">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#161618] p-7 text-center text-white shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center bg-brand text-2xl text-white">
              ♥
            </div>
            <p className="mb-2 text-sm text-white/60">Mutual Vibe</p>
            <h2 className="font-display text-4xl tracking-[-0.03em]">It&apos;s a Vibe.</h2>
            <p className="mt-3 text-white/70">
              You and {chat.mutualVibe.partnerDisplayName || 'your match'} both sent a Vibe.
            </p>
            <div className="mt-3 text-sm">
              {chat.mutualVibe.saved ? (
                <span className="text-green-300">Connection saved ✓</span>
              ) : (
                <span className="text-amber-300">{chat.mutualVibe.error || 'Connection not saved yet.'}</span>
              )}
            </div>
            <div className="mt-6 grid gap-3">
              {chat.mutualVibe.saved && chat.mutualVibe.connectionId && (
                <>
                  <Link
                    href={`/connections/${chat.mutualVibe.connectionId}`}
                    className="rounded-xl bg-white px-4 py-3 font-bold text-black transition hover:bg-white/90"
                  >
                    Message later
                  </Link>
                </>
              )}
              <button
                onClick={chat.dismissMutualVibe}
                className="rounded-xl border border-white/15 px-4 py-3 font-semibold text-white/90 hover:bg-white/10"
              >
                Keep talking
              </button>
            </div>
          </div>
        </div>
      )}

      <VideoChatModals
        isReportModalOpen={isReportModalOpen}
        closeReportModal={closeReportModal}
        onSubmitReport={handleReport}
        reportedUserId={chat.currentPeerUserId || undefined}
        showKeyboardHelp={state.showKeyboardHelp}
        setShowKeyboardHelp={state.setShowKeyboardHelp}
        keyboardShortcuts={state.keyboardShortcuts}
        showTutorial={state.showTutorial}
        setShowTutorial={state.setShowTutorial}
        showSafetyGuidelines={state.showSafetyGuidelines}
        setShowSafetyGuidelines={state.setShowSafetyGuidelines}
        showTroubleshooting={state.showTroubleshooting}
        setShowTroubleshooting={state.setShowTroubleshooting}
        isDarkTheme={state.isDarkTheme}
        showReportPanel={state.showReportPanel}
        setShowReportPanel={state.setShowReportPanel}
        reportReason={state.reportReason}
        setReportReason={state.setReportReason}
        isReporting={state.isReporting}
        reportSuccess={state.reportSuccess}
        onSubmitLegacyReport={handleSubmitLegacyReport}
      />
    </div>
  )
}
