'use client'

import MessageBar from './MessageBar'
import type { ChatMessage } from '@/types/videoChat'

interface ChatPanelProps {
  isChatOpen: boolean
  onClose?: () => void
  isDarkTheme: boolean
  hasPeer: boolean
  updatedMessages: ChatMessage[]
  newMessage: string
  isPeerTyping: boolean
  markAllAsRead: () => void
  handleMessageChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  handleSendMessage: (e: React.FormEvent) => void
  onFocus?: () => void
}

export default function ChatPanel({
  isChatOpen,
  onClose,
  isDarkTheme,
  hasPeer,
  updatedMessages,
  newMessage,
  isPeerTyping,
  markAllAsRead,
  handleMessageChange,
  handleSendMessage,
  onFocus,
}: ChatPanelProps) {
  const showBubbles = isChatOpen

  const handleFocus = () => {
    markAllAsRead()
    onFocus?.()
  }

  return (
    <section aria-label="Chat" className="pointer-events-auto w-full max-w-md rounded-2xl bg-night-raised border border-white/15 shadow-xl p-3">
      <div className="flex items-center justify-between px-2 mb-2"><span className="font-semibold text-white">Chat</span><button type="button" onClick={onClose} aria-label="Close chat" className="min-h-11 min-w-11 text-white text-xl">×</button></div>
      <MessageBar
      messages={updatedMessages}
      value={newMessage}
      onChange={handleMessageChange}
      onSend={handleSendMessage}
      disabled={!hasPeer}
      isPeerTyping={isPeerTyping}
      showBubbles={showBubbles}
      onFocus={handleFocus}
      isDarkTheme={isDarkTheme}
    />
    </section>
  )
}
