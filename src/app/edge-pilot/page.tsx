'use client'
import { useEffect, useRef, useState } from 'react'
import { createWebEdgePilot } from '@/lib/edgeClient'
import Logo from '@/components/Logo'
import VibeRounds from '@/components/video-chat/VibeRounds'
import { getIceConfiguration } from '@/lib/iceServers'
import { createEdgePilot, type PilotState } from '../../../shared/edgePilot'

const themes = [['music-memories','Music & memories'],['weekend-adventures','Weekend adventures'],['curious-minds','Curious minds']]
export default function EdgePilotPage() {
  const [state,setState] = useState<PilotState>({phase:'idle',message:'Checking staging access…'})
  const [safetyBusy,setSafetyBusy]=useState(false),[safetyNotice,setSafetyNotice]=useState(''),[reportOpen,setReportOpen]=useState(false)
  const [blocked,setBlocked]=useState(false),[reported,setReported]=useState(false)
  const safetyLock=useRef(false)
  const safetyAction=async(action:'report'|'block',reason?:string)=>{
    const pilot=controller.current,target=pilot?.safetyTarget()
    if(!target||safetyLock.current)return
    if(action==='block'&&!window.confirm('Block this person? Your Connection and conversation will be removed.'))return
    safetyLock.current=true;setSafetyBusy(true);setSafetyNotice('');pilot?.leave()
    try{
      const res=await fetch(action==='block'?'/api/blocks':'/api/reports',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='block'?{blockedUserId:target}:{reportedUserId:target,reason})})
      if(!res.ok)throw Error('Request failed')
      if(action==='block')setBlocked(true);else {setReported(true);setReportOpen(false)}
      setSafetyNotice(action==='block'?'Person blocked.':'Report submitted for review.')
    }catch{setSafetyNotice('The request failed. Your call has ended; please retry.')}
    finally{safetyLock.current=false;setSafetyBusy(false)}
  }
  const [roomDraft,setRoomDraft]=useState('')
  const [connectionId,setConnectionId] = useState('')
  const [enabled,setEnabled] = useState(false)
  const controller = useRef<ReturnType<typeof createEdgePilot> | null>(null)
  const local = useRef<HTMLVideoElement>(null), remote = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    let alive = true
    try {
      const client = createWebEdgePilot()
      const pilot = createEdgePilot({client,onState:s=>{if(alive)setState(s)},prepareMedia:async callbacks=>{
        const stream = await navigator.mediaDevices.getUserMedia({video:true,audio:true})
        let pc: RTCPeerConnection
        try { pc = new RTCPeerConnection(await getIceConfiguration(true)) }
        catch(e){stream.getTracks().forEach(t=>t.stop());throw e}
        let other: MediaStream | null = null
        try {
          stream.getTracks().forEach(t=>pc.addTrack(t,stream))
          if(local.current)local.current.srcObject=stream
          pc.ontrack=e=>{other=e.streams[0]??null;if(remote.current)remote.current.srcObject=other}
          pc.onicecandidate=e=>{if(e.candidate)callbacks.ice(e.candidate.toJSON())}
          pc.onconnectionstatechange=()=>{if(pc.connectionState==='connected')callbacks.connected();if(['failed','closed'].includes(pc.connectionState))callbacks.failed()}
          return {peer:pc,streams:()=>[stream,other],setMuted:muted=>stream.getAudioTracks().forEach(t=>{t.enabled=!muted}),setCameraOff:off=>stream.getVideoTracks().forEach(t=>{t.enabled=!off}),
            switchCamera:async()=>{const track=stream.getVideoTracks()[0];if(!track?.applyConstraints)return;const current=track.getSettings?.().facingMode;await track.applyConstraints({facingMode:current==='environment'?'user':'environment'})},
            offer:async()=>{const offer=await pc.createOffer();await pc.setLocalDescription(offer);return {type:offer.type,sdp:offer.sdp}},
            answer:async value=>{await pc.setRemoteDescription(value as RTCSessionDescriptionInit);const a=await pc.createAnswer();await pc.setLocalDescription(a);return {type:a.type,sdp:a.sdp}},
            receiveAnswer:async value=>{await pc.setRemoteDescription(value as RTCSessionDescriptionInit)},
            ice:async value=>{await pc.addIceCandidate(value as RTCIceCandidateInit)},
          }
        }catch(e){pc.close();stream.getTracks().forEach(t=>t.stop());throw e}
      }})
      controller.current=pilot;pilot.watchCalls();setEnabled(true);setState({phase:'idle',message:'Select a test theme.'})
      const params=new URLSearchParams(window.location.search), requested=(params.get('connectionId')??params.get('connection')), theme=params.get('themeId'), incoming=(params.get('incomingCallId')??params.get('incomingCall'))
      if(incoming){void pilot.acceptIncoming(incoming)}else if(requested&&/^[a-zA-Z0-9_-]{1,80}$/.test(requested)){setConnectionId(requested);void pilot.callConnection(requested)}else if(theme&&themes.some(([id])=>id===theme)){void pilot.start(theme)}
    }catch{setState({phase:'ended',message:'Edge pilot is disabled.'})}
    const visibility=()=>{if(document.hidden)controller.current?.onBackground();else controller.current?.onForeground()}
    document.addEventListener('visibilitychange',visibility)
    return ()=>{alive=false;controller.current?.dispose();controller.current=null;document.removeEventListener('visibilitychange',visibility)}
  },[])
  return <main className="min-h-screen bg-night text-white p-6"><div className="mx-auto max-w-3xl space-y-5">
    <Logo tone="night"/><p className="text-sm text-signal">Controlled video preview</p><h1 className="font-display text-3xl">Vibe Room</h1>
    <p className="text-sm text-slate-300">Controlled test accounts only. No public matchmaking or chat. Existing test Connections can call each other. Vibe activities are under test. Relay-only connectivity test; approved TURN configuration required.</p>
    <p role="status">{state.message}</p>
    {enabled&&state.phase==='idle'&&themes.map(([id,label])=><button key={id} className="rounded-lg bg-brand p-3 mr-2" onClick={()=>void controller.current?.start(id)}>{label}</button>)}
    {enabled&&state.phase==='idle'&&<div className="space-y-2"><label htmlFor="edge-connection">Existing test Connection ID</label><input id="edge-connection" value={connectionId} onChange={e=>setConnectionId(e.target.value)} className="block rounded border bg-night-raised p-2"/><button disabled={!connectionId.trim()} onClick={()=>void controller.current?.callConnection(connectionId.trim())} className="rounded bg-brand p-3">Call Connection</button></div>}
    {state.phase==='incoming'&&<div><button onClick={()=>void controller.current?.answerCall(true)} className="rounded bg-brand p-3">Answer call</button><button onClick={()=>void controller.current?.answerCall(false)} className="p-3">Decline</button></div>}
    {state.phase==='calling'&&<button onClick={()=>void controller.current?.cancelCall()} className="rounded border p-3">Cancel call</button>}
    {state.phase==='offered'&&state.invitation&&<div className="space-y-3"><p>Shared interests: {state.invitation.sharedInterests.join(', ')}</p><button disabled={state.invitation.accepted} onClick={()=>void controller.current?.answer(true)} className="rounded bg-brand p-3">{state.invitation.accepted?'Accepted':'Accept introduction'}</button><button onClick={()=>void controller.current?.answer(false)} className="ml-3 p-3">Decline</button></div>}
    {state.phase==='introduced'&&<button className="rounded bg-brand p-3" onClick={()=>controller.current?.confirm()}>Start video when both agree</button>}
    <div className="grid grid-cols-2 gap-3"><video ref={local} muted autoPlay playsInline className="bg-black w-full aspect-video rounded"/><video ref={remote} autoPlay playsInline className="bg-black w-full aspect-video rounded"/></div>
    {state.phase==='live'&&<div className="flex gap-3"><button aria-pressed={!!state.muted} onClick={()=>controller.current?.toggleMute()} className="rounded border p-3">{state.muted?'Unmute':'Mute'}</button><button aria-pressed={!!state.cameraOff} onClick={()=>controller.current?.toggleCamera()} className="rounded border p-3">{state.cameraOff?'Turn camera on':'Turn camera off'}</button><button disabled={!!state.cameraOff} onClick={()=>controller.current?.switchCamera()} className="rounded border p-3">Switch camera</button></div>}
    {state.phase==='live'&&!state.directCall&&<section className="space-y-2 rounded-xl border border-line p-4"><h2 className="font-semibold">Room chat</h2><p className="text-sm text-white/60">Messages disappear when the call ends.</p><div className="max-h-40 overflow-y-auto" role="log" aria-live="polite">{state.roomMessages?.map(m=><p key={m.id} className="break-words py-1"><strong>{m.mine?'You':'Your partner'}: </strong>{m.content}</p>)}</div><form className="flex gap-2" onSubmit={e=>{e.preventDefault();if(controller.current?.sendRoomChat(roomDraft))setRoomDraft('')}}><input aria-label="Room message" maxLength={1000} value={roomDraft} onChange={e=>setRoomDraft(e.target.value)} className="min-w-0 flex-1 rounded border bg-night-raised p-2"/><button disabled={!roomDraft.trim()} className="rounded bg-brand px-3" type="submit">Send</button></form></section>}
    {state.peerUserId&&<section className="space-y-2"><div className="flex gap-3"><button disabled={safetyBusy||reported} onClick={()=>setReportOpen(v=>!v)} className="rounded border border-red-400 p-3">Report person</button><button disabled={safetyBusy||blocked} onClick={()=>void safetyAction('block')} className="rounded border border-red-400 p-3">Block person</button></div>
    {reportOpen&&!reported&&<div className="space-y-2"><p>Choose a report reason. Submitting also ends the call.</p>{['Nudity or sexual content','Harassment','Hate or threats','Spam or scam','Underage user','Other'].map(reason=><button key={reason} disabled={safetyBusy} onClick={()=>void safetyAction('report',reason)} className="block rounded border p-2">{reason}</button>)}</div>}</section>}
    {safetyNotice&&<p role="status">{safetyNotice}</p>}
    {state.vibe&&<VibeRounds room={state.vibe} roomError={state.vibeError} onAnswer={choice=>controller.current?.answerVibe(choice)} onNext={()=>controller.current?.nextVibe()} onContribute={choice=>controller.current?.contributeVibe(choice)} onApprove={()=>controller.current?.approveVibe()}/>}
    {state.vibe?.completed&&<p>Both participants approved the shared creation.</p>}
    {state.vibe?.completed&&!state.connectionId&&<button onClick={()=>controller.current?.tapVibe()} className="rounded bg-brand p-3">{state.vibeRecorded?'Vibe recorded · waiting for mutual interest':'Vibe privately'}</button>}
    {state.vibeError&&<p role="status">{state.vibeError}</p>}
    {state.connectionId&&<a href={'/connections/'+state.connectionId}>Connection saved · Open Connection</a>}
    {enabled&&state.phase!=='ended'&&<button className="rounded border p-3" onClick={()=>controller.current?.leave()}>End session</button>}
    <a className="block underline" href="/sessions">Return to regular Meetopia</a>
  </div></main>
}
