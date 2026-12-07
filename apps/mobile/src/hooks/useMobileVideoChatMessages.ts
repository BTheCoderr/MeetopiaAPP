import { useCallback, useEffect, useRef, useState } from 'react'
import { Socket } from 'socket.io-client'
import type { ChatMessage } from '@/types/videoChat'

interface Options {
  socket: Socket | null
  currentPeer: string | null
  enabled?: boolean
}

export function useMobileVideoChatMessages({ socket, currentPeer, enabled = true }: Options) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const sending = useRef(false)
  const epoch = useRef(0)
  const [isPeerTyping, setIsPeerTyping] = useState(false)
  const typingRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!enabled || !socket) return
    const onMessage = (data: { id: string; text: string; from: string; timestamp: number }) => {
      if (data.from === socket.id) return
      setMessages(prev => [...prev, { id: data.id, text: data.text, sender: 'peer', timestamp: data.timestamp ?? Date.now() }])
    }
    const onTypingStart = ({ from }: { from: string }) => { if (from === currentPeer) setIsPeerTyping(true) }
    const onTypingStop = ({ from }: { from: string }) => { if (from === currentPeer) setIsPeerTyping(false) }
    socket.on('chat-message', onMessage); socket.on('typing-start', onTypingStart); socket.on('typing-stop', onTypingStop)
    return () => { socket.off('chat-message', onMessage); socket.off('typing-start', onTypingStart); socket.off('typing-stop', onTypingStop) }
  }, [socket, currentPeer, enabled])

  useEffect(() => {
    epoch.current += 1
    sending.current = false
    setError(null)
    setNewMessage('')
    if (!enabled) return
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      setMessages([])
      setIsPeerTyping(false)
    })
    return () => { active = false }
  }, [currentPeer, enabled])

  useEffect(() => {
    if (!enabled || !socket || !currentPeer || messages.length === 0) return
    const unreadIds = messages.filter(m => m.sender === 'peer' && !m.read).map(m => m.id)
    if (unreadIds.length === 0) return
    socket.emit('mark-messages-read', { messageIds: unreadIds, to: currentPeer })
    void Promise.resolve().then(() => {
      setMessages(prev => prev.map(m => unreadIds.includes(m.id) ? { ...m, read: true, readAt: Date.now() } : m))
    })
  }, [messages, currentPeer, socket, enabled])

  useEffect(() => {
    if (!enabled || !socket) return
    const onRead = ({ messageIds }: { messageIds: string[] }) => setMessages(prev => prev.map(m => messageIds.includes(m.id) ? { ...m, read: true, readAt: Date.now() } : m))
    socket.on('message-read', onRead)
    return () => { socket.off('message-read', onRead) }
  }, [socket, enabled])

  const handleMessageChange = useCallback((text: string) => {
    setNewMessage(text)
    setError(null)
    if (!enabled || !socket || !currentPeer) return
    socket.emit('typing-start', { to: currentPeer })
    if (typingRef.current) clearTimeout(typingRef.current)
    typingRef.current = setTimeout(() => socket.emit('typing-stop', { to: currentPeer }), 2000)
  }, [socket, currentPeer, enabled])

  const handleSendMessage = useCallback(() => {
    if (!enabled || !socket?.connected || !newMessage.trim() || !currentPeer || sending.current) return
    const id = `${socket.id}-${Date.now()}`, text = newMessage.trim()
    sending.current = true
    setError(null)
    const generation = epoch.current
    socket.timeout(8000).emit('chat-message', { id, text, to: currentPeer },
      (err: Error | null, result?: { ok: boolean; error?: string; timestamp?: number }) => {
        if (generation !== epoch.current) return
        sending.current = false
        if (err || !result?.ok) { setError(result?.error || 'Message not confirmed. Please check your connection.'); return }
        setMessages(prev => [...prev, { id, text, sender: 'me', timestamp: result.timestamp || Date.now() }])
        setNewMessage(value => value.trim() === text ? '' : value)
        if (typingRef.current) clearTimeout(typingRef.current)
        socket.emit('typing-stop', { to: currentPeer })
      })
  }, [newMessage, socket, currentPeer, enabled])

  return { messages, error, newMessage, isPeerTyping, handleMessageChange, handleSendMessage }
}
