import { type createEdgeClient, type EdgeEvent } from './edgeTransport'
import type { MediaStreamLike, PeerLike } from './edgeMediaLease'
import type { VibeRoomState } from './edgeVibeTypes'

type Client = ReturnType<typeof createEdgeClient>
type Room = Awaited<ReturnType<Client['openRoom']>>
export type RoomChatMessage = {id:string;content:string;mine:boolean;createdAt:number}
export type PilotState = { phase: 'idle'|'calling'|'incoming'|'searching'|'offered'|'joining'|'introduced'|'accepted'|'connecting'|'live'|'ended'; message: string; roomMessages?: RoomChatMessage[]; directCall?: boolean; peerUserId?: string; muted?: boolean; cameraOff?: boolean; call?: { id: string; connectionId: string; expiresAt: number }; vibe?: VibeRoomState; vibeError?: string; vibeRecorded?: boolean; connectionId?: string; invitation?: { id: string; sharedInterests: string[]; accepted: boolean } }
export type PilotMedia = {
  setMuted?: (muted: boolean) => void; setCameraOff?: (off: boolean) => void; switchCamera?: () => void | Promise<void>
  peer: PeerLike; streams: () => (MediaStreamLike | null)[]
  offer: () => Promise<unknown>; answer: (offer: unknown) => Promise<unknown>
  receiveAnswer: (answer: unknown) => Promise<void>; ice: (candidate: unknown) => Promise<void>
}
export function createEdgePilot(options: {
  client: Client
  prepareMedia: (callbacks: { ice: (candidate: unknown) => void; connected: () => void; failed: () => void }) => Promise<PilotMedia>
  onState: (state: PilotState) => void
}) {
  let state: PilotState = { phase: 'idle', message: 'Select a theme to begin.' }
  let room: Room | null = null, media: PilotMedia | null = null
  let generation = 0, polling: ReturnType<typeof setTimeout> | undefined
  let busy = false, stopped = false, currentRoom = '', preparing = false, directMode = false, watchingCalls = false, background = false
  let work = Promise.resolve(), pendingIce: unknown[] = [], remoteReady = false
  const publish = (next: PilotState) => { state = next; options.onState(next) }
  function clean(m: PilotMedia | null) {
    try { m?.peer.close() } catch {}
    try { for (const stream of m?.streams() ?? []) for (const track of stream?.getTracks() ?? []) { try { track.stop() } catch {} } } catch {}
  }
  function end(reason = 'Session ended.', notify = true) {
    if (stopped) return
    stopped = true; generation++; clearTimeout(polling)
    const previous = room; room = null; clean(media); media = null
    if (notify) previous?.leave(); else previous?.dispose()
    if (notify && !previous && state.phase === 'calling' && state.call) void options.client.directCancel(state.call.id).catch(() => {})
    else if (notify && !previous && state.phase === 'incoming' && state.call) void options.client.directAnswer(state.call.id,false).catch(() => {})
    else if (notify && !previous && state.phase !== 'idle') void options.client.leave().catch(() => {})
    publish({ phase: 'ended', message: reason, peerUserId: state.peerUserId })
  }
  function active(g: number) { return g === generation && !stopped && !background }
  function enqueue(fn: () => Promise<void>) {
    const g = generation
    work = work.then(async () => { if (active(g)) await fn() }).catch(() => { if (active(g)) end('Media connection ended.') })
  }
  async function flushIce() {
    if (!media || !remoteReady) return
    for (const candidate of pendingIce.splice(0)) await media.ice(candidate)
  }
  function event(m: EdgeEvent) {
    if (stopped) return
    if (m.type === 'introduction') {
      if(typeof m.peerUserId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(m.peerUserId))return end('Unable to verify the other participant.')
      publish({ phase: 'introduced', directCall:directMode, peerUserId:m.peerUserId, message: 'Both accounts are ready. Confirm before starting camera and microphone.' })
    }
    if (m.type === 'consented') {
      if (preparing || typeof m.offerer !== 'boolean') return
      preparing = true
      const g = generation
      publish({ ...state, phase: 'connecting', message: 'Opening camera and microphone…' })
      enqueue(async () => {
        if (!room?.canUseMedia()) throw new Error('authorization expired')
        const local = await options.prepareMedia({
          ice: candidate => { if (active(g) && room?.canUseMedia()) room.sendSignal('ice', candidate) },
          connected: () => { if (active(g) && room?.canUseMedia()) publish({ ...state, phase: 'live', message: 'Video connected.' }) },
          failed: () => { if (active(g)) end('Video connection failed.') },
        })
        if (!active(g) || !room?.canUseMedia()) { clean(local); if (active(g)) end('Authorization expired.'); return }
        media = local
        if (m.offerer) {
          const offer = await local.offer()
          if (active(g) && !room?.sendSignal('offer', offer)) throw new Error('offer rejected')
        }
      })
    }
    if (m.type === 'offer' || m.type === 'answer' || m.type === 'ice') enqueue(async () => {
      if (!room?.canUseMedia() || !media) throw new Error('media unavailable')
      const g = generation
      if (m.type === 'offer') {
        const answer = await media.answer(m.payload); remoteReady = true; await flushIce()
        if (active(g) && !room?.sendSignal('answer', answer)) throw new Error('answer rejected')
      } else if (m.type === 'answer') {
        await media.receiveAnswer(m.payload); remoteReady = true; await flushIce()
      } else if (remoteReady) await media.ice(m.payload)
      else { if (pendingIce.length >= 100) throw new Error('too many candidates'); pendingIce.push(m.payload) }
    })
    if (m.type==='room-chat' && !directMode && room?.canUseMedia() && typeof m.id==='string' && /^[0-9a-f-]{36}$/.test(m.id) && typeof m.content==='string' && m.content.length<=1000 && typeof m.mine==='boolean' && typeof m.createdAt==='number') {
      const messages=state.roomMessages??[]
      if(!messages.some(x=>x.id===m.id))publish({...state,roomMessages:[...messages,{id:m.id,content:m.content,mine:m.mine,createdAt:m.createdAt}].slice(-100)})
    }
    if (m.type === 'vibe-room-state' && room?.canUseMedia()) {
      const v = m.payload as VibeRoomState | undefined
      if (v && v.sessionId === currentRoom && Number.isInteger(v.index) && v.index >= 0 && v.index <= 3 && v.total === 4 && typeof v.completed === 'boolean') publish({ ...state, vibe: v, vibeError: undefined })
    }
    if (m.type === 'vibe-recorded' && state.vibe?.completed) publish({ ...state, vibeRecorded: true, vibeError: undefined })
    if (m.type === 'mutual-vibe' && state.vibe?.completed && typeof m.connectionId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(m.connectionId)) publish({ ...state, connectionId: m.connectionId, vibeError: undefined })
    if (m.type === 'error' && m.code === 'connection_save_failed') publish({ ...state, vibeRecorded: false, vibeError: 'Could not save your Connection. Try Vibe again.' })
    if (m.type === 'error' && m.code === 'invalid_vibe_action') publish({ ...state, vibeError: 'That activity action is no longer available.' })
    if (m.type === 'error' && m.code === 'authorization_required') end('Video authorization expired.')
  }
  async function apply(result: Record<string, unknown>, g: number) {
    if (!active(g)) return
    if (directMode && result.code === 'not_available' && state.phase === 'idle') return
    if (directMode && (result.code === 'calling' || result.code === 'incoming')) {
      const id=result.callId, connectionId=result.connectionId ?? state.call?.connectionId, expiresAt=result.expiresAt
      if(typeof id!=='string'||typeof connectionId!=='string'||typeof expiresAt!=='number'||expiresAt<=Date.now())throw new Error('invalid call')
      publish({phase:result.code,message:result.code==='incoming'?'Incoming Connection call.':'Calling your Connection…',call:{id,connectionId,expiresAt}})
    } else if (directMode && result.code === 'idle' && state.phase === 'idle') {
      return
    } else if (directMode && result.code === 'idle' && (state.phase === 'calling'||state.phase === 'incoming')) {
      publish({phase:'idle',message:'Call ended. Select a theme or call a Connection.'})
    } else if (result.code === 'offered') {
      const i = result.invitation as { id?: unknown; sharedInterests?: unknown; accepted?: unknown }
      if (!i || typeof i.id !== 'string' || !Array.isArray(i.sharedInterests) || !i.sharedInterests.every(x => typeof x === 'string')) throw new Error('invalid invitation')
      publish({ phase: 'offered', message: 'A compatible introduction is available.', invitation: { id: i.id, sharedInterests: i.sharedInterests, accepted: i.accepted === true } })
    } else if ((result.code === 'approved' || result.code === 'room_active') && typeof result.roomId === 'string') {
      if (currentRoom) return
      currentRoom = result.roomId; clearTimeout(polling)
      publish({ phase: 'joining', message: 'Joining private test room…' })
      const opened = await options.client.openRoom(currentRoom, {
        getPeer: () => media?.peer ?? null, getStreams: () => media?.streams() ?? [],
        onEvent: event, onTerminated: () => end('Video authorization ended.', false),
      })
      if (!active(g)) opened.dispose(); else room = opened
    } else if (result.code === 'searching' || result.code === 'retry' || result.code === 'recorded') {
      if (result.code === 'searching') publish({ phase: 'searching', message: 'Searching for a compatible test account…' })
    } else if (result.code === 'idle' || result.code === 'declined' || result.code === 'cancelled') {
      end('Introduction ended. Reopen the pilot to try again.')
    } else throw new Error('matchmaking unavailable')
  }
  function poll(g: number) {
    clearTimeout(polling)
    if (!active(g) || currentRoom) return
    polling = setTimeout(async () => {
      if (!active(g)) return
      if (!busy) {
        busy = true
        try { await apply(await (directMode ? options.client.directStatus() : options.client.status()), g) } catch { if (active(g)&&state.phase!=='idle') end('Matchmaking unavailable.') } finally { busy = false }
      }
      poll(g)
    }, 2000)
  }
  return {
    watchCalls() {
      if(stopped||watchingCalls||state.phase!=='idle')return
      watchingCalls=true;directMode=true;poll(generation)
    },
    async callConnection(connectionId: string) {
      if(stopped||busy||state.phase!=='idle'||!/^[a-zA-Z0-9_-]{1,80}$/.test(connectionId))return
      clearTimeout(polling);directMode=true;const g=++generation;busy=true
      try {
        const r=await options.client.directInvite(connectionId)
        if(r.code==='calling') await apply({...r,connectionId},g)
        else if(active(g))publish({phase:'idle',message:'Connection call unavailable.'})
      }catch{if(active(g))publish({phase:'idle',message:'Unable to start call.'})}finally{busy=false;poll(g)}
    },
    async answerCall(accept: boolean) {
      if(stopped||busy||state.phase!=='incoming'||!state.call)return
      const g=generation;busy=true
      try{
        const r=await options.client.directAnswer(state.call.id,accept)
        if(r.code==='declined')publish({phase:'idle',message:'Call declined.'})
        else await apply(r,g)
      }catch{if(active(g))end('Call unavailable.')}finally{busy=false;poll(g)}
    },
    async cancelCall() {
      if(stopped||busy||state.phase!=='calling'||!state.call)return
      const g=generation;busy=true
      try{
        const r=await options.client.directCancel(state.call.id)
        if(r.code==='cancelled')publish({phase:'idle',message:'Call cancelled.'})
        else await apply(await options.client.directStatus(),g)
      }catch{if(active(g))end('Call unavailable.')}finally{busy=false;poll(g)}
    },
    async start(theme: string) {
      if (state.phase !== 'idle' || busy || stopped) return
      clearTimeout(polling); directMode = false; const g = ++generation; busy = true
      publish({ phase: 'searching', message: 'Searching…' })
      try { await apply(await options.client.join(theme), g); poll(g) }
      catch { if (active(g)) end('Unable to start the pilot.') } finally { busy = false }
    },
    async answer(accept: boolean) {
      if (state.phase !== 'offered' || !state.invitation || state.invitation.accepted || busy || stopped) return
      const g = generation, invitation = state.invitation; busy = true
      if (accept) publish({ ...state, invitation: { ...invitation, accepted: true } })
      try { await apply(await options.client.answer(invitation.id, accept), g); poll(g) }
      catch { if (active(g)) end('Introduction unavailable.') } finally { busy = false }
    },
    toggleMute() {
      if(!media?.setMuted||!room?.canUseMedia()||state.phase!=='live')return
      const muted=!state.muted;media.setMuted(muted);publish({...state,muted})
    },
    toggleCamera() {
      if(!media?.setCameraOff||!room?.canUseMedia()||state.phase!=='live')return
      const cameraOff=!state.cameraOff;media.setCameraOff(cameraOff);publish({...state,cameraOff})
    },
    switchCamera() {
      if(!media?.switchCamera||!room?.canUseMedia()||state.phase!=='live'||state.cameraOff)return
      void Promise.resolve(media.switchCamera()).catch(()=>{})
    },
    async acceptIncoming(callId:string) {
      if(stopped||busy||state.phase!=='idle'||!/^[0-9a-f-]{36}$/.test(callId))return
      clearTimeout(polling);directMode=true;const g=++generation;busy=true
      try{
        const r=await options.client.directStatus()
        if(r.code!=='incoming'||r.callId!==callId)throw Error('call expired')
        await apply(r,g)
        if(!active(g))return
        await apply(await options.client.directAnswer(callId,true),g)
      }catch{if(active(g))end('Incoming call is no longer available.',false)}finally{busy=false;poll(g)}
    },
    confirm() {
      if (state.phase === 'introduced' && room?.accept()) publish({ ...state, phase: 'accepted', message: 'Waiting for the other participant…' })
    },
    nextVibe: () => { if (state.vibe && !state.vibe.completed) room?.sendVibe('vibe-room-next') },
    answerVibe: (choice: string) => { if (state.vibe?.index === 1) room?.sendVibe('vibe-room-answer', { choice }) },
    contributeVibe: (choice: string) => { if (state.vibe?.index === 3) room?.sendVibe('vibe-room-contribute', { choice }) },
    approveVibe: () => { if (state.vibe?.bridge?.proposal && !state.vibe.completed) room?.sendVibe('vibe-room-approve', { revision: state.vibe.bridge.revision, share: true }) },
    tapVibe: () => { if (state.vibe?.completed && !state.connectionId) room?.tapVibe() },
    sendRoomChat: (content:string) => !directMode && state.phase==='live' && !!room?.sendRoomChat(content),
    safetyTarget: () => state.peerUserId ?? null,
    leave: () => end(), dispose: () => end('Session closed.'),
    onForeground: () => { background=false; room?.onForeground(); if(watchingCalls&&state.phase==='idle'&&!stopped)poll(generation) },
    onBackground: () => { background=true; clearTimeout(polling); if (state.phase !== 'idle' && state.phase !== 'ended') end('Pilot closed while in background.') },
  }
}
