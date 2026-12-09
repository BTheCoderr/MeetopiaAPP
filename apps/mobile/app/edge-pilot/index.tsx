import { useEffect, useRef, useState } from 'react'
import { Alert, AppState, View, Text, Pressable, TextInput, ScrollView, StyleSheet, Platform } from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { createMobileEdgePilot } from '@/lib/edgeClient'
import { currentProduct } from '@/lib/currentProduct'
import ReportModal, { type ReportCategory } from '@/components/safety/ReportModal'
import VibeRounds from '@/components/video/VibeRounds'
import { getIceConfiguration } from '@/lib/iceServers'
import { MediaStream, RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, RTCView, mediaDevices } from '@/lib/webrtc'
import { createEdgePilot, type PilotState } from '../../../../shared/edgePilot'
import Brandmark from '@/components/ui/Brandmark'
import { colors, displayFamily } from '@/theme/theme'

// react-native-webrtc implements EventTarget at runtime; its declarations omit these methods.
type PilotPeerEvents = {
 addEventListener(name:'track', listener:(event:{streams:readonly MediaStream[]})=>void):void
 addEventListener(name:'icecandidate', listener:(event:{candidate:RTCIceCandidate|null})=>void):void
 addEventListener(name:'connectionstatechange', listener:()=>void):void
 removeEventListener(name:'track', listener:(event:{streams:readonly MediaStream[]})=>void):void
 removeEventListener(name:'icecandidate', listener:(event:{candidate:RTCIceCandidate|null})=>void):void
 removeEventListener(name:'connectionstatechange', listener:()=>void):void
}
function PilotButton({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,disabled&&{opacity:.5}]}><Text style={styles.text}>{label}</Text></Pressable>
}
const themes = [['music-memories','Music & memories'],['weekend-adventures','Weekend adventures'],['curious-minds','Curious minds']]
export default function EdgePilotScreen() {
 const params=useLocalSearchParams<{connectionId?:string;themeId?:string;incomingCallId?:string}>()
 const requested=typeof params.connectionId==='string'?params.connectionId:''
 const incoming=typeof params.incomingCallId==='string'?params.incomingCallId:''
 const theme=typeof params.themeId==='string'?params.themeId:''
 const router=useRouter(), controller=useRef<ReturnType<typeof createEdgePilot>|null>(null)
 const [state,setState]=useState<PilotState>({phase:'idle',message:'Checking staging access…'})
 const [safetyBusy,setSafetyBusy]=useState(false),[reportOpen,setReportOpen]=useState(false),[reported,setReported]=useState(false),[blocked,setBlocked]=useState(false)
 const safetyLock=useRef(false)
 const safetyAction=async(action:'report'|'block',reason?:ReportCategory)=>{
  const pilot=controller.current,target=pilot?.safetyTarget()
  if(!target||safetyLock.current)return
  safetyLock.current=true;setSafetyBusy(true);pilot?.leave()
  try{
   if(action==='block'){await currentProduct.blocks.block(target);setBlocked(true)}
   else if(reason){await currentProduct.reports.create(target,reason);setReported(true)}
   Alert.alert(action==='block'?'Person blocked':'Report submitted',action==='report'?'The Meetopia team will review your report.':'Your Connection and conversation have been removed.')
  }catch{Alert.alert('Request failed','Your call has ended. Please retry.')}
  finally{safetyLock.current=false;setSafetyBusy(false)}
 }
 const [roomDraft,setRoomDraft]=useState('')
 const [connectionId,setConnectionId]=useState('')
 const [enabled,setEnabled]=useState(false),[local,setLocal]=useState<MediaStream|null>(null),[remote,setRemote]=useState<MediaStream|null>(null)
 useEffect(()=>{
  let alive=true
  const initialize=async()=>{
  // Publish readiness after this effect has registered its lifecycle cleanup.
  await Promise.resolve()
  if(!alive)return
  try{
   if(Platform.OS==='web')throw new Error('Native pilot only')
   const client=createMobileEdgePilot()
   const pilot=createEdgePilot({client,onState:s=>{if(alive){setState(s);if(s.phase==='ended'){setLocal(null);setRemote(null)}}},prepareMedia:async callbacks=>{
    const stream=await mediaDevices.getUserMedia({audio:true,video:true})
    let pc:RTCPeerConnection
    try{pc=new RTCPeerConnection(await getIceConfiguration(true))}catch(e){stream.getTracks().forEach(t=>t.stop());throw e}
    let other:MediaStream|null=null
    try{
     stream.getTracks().forEach(t=>pc.addTrack(t,stream))
     if(alive)setLocal(stream)
     const events=pc as unknown as PilotPeerEvents
     if(typeof events.addEventListener!=='function'||typeof events.removeEventListener!=='function')throw new Error('Native WebRTC events unavailable')
     const onTrack=(e:{streams:readonly MediaStream[]})=>{other=e.streams[0]??null;if(alive)setRemote(other)}
     const onIce=(e:{candidate:RTCIceCandidate|null})=>{if(e.candidate)callbacks.ice(e.candidate.toJSON())}
     const onState=()=>{if(pc.connectionState==='connected')callbacks.connected();if(['failed','closed'].includes(pc.connectionState))callbacks.failed()}
     events.addEventListener('track',onTrack)
     events.addEventListener('icecandidate',onIce)
     events.addEventListener('connectionstatechange',onState)
     let closed=false
     return {peer:{close:()=>{
      if(closed)return
      closed=true
      try{
       events.removeEventListener('track',onTrack)
       events.removeEventListener('icecandidate',onIce)
       events.removeEventListener('connectionstatechange',onState)
      }finally{pc.close()}
     }},streams:()=>[stream,other],setMuted:muted=>stream.getAudioTracks().forEach(t=>{t.enabled=!muted}),setCameraOff:off=>stream.getVideoTracks().forEach(t=>{t.enabled=!off}),
      switchCamera:()=>{const track=stream.getVideoTracks()[0] as {enabled?:boolean;_switchCamera?:()=>void}|undefined;if(track?.enabled!==false)track?._switchCamera?.()},
      offer:async()=>{const o=await pc.createOffer({});await pc.setLocalDescription(o);return {type:o.type,sdp:o.sdp}},
      answer:async value=>{await pc.setRemoteDescription(new RTCSessionDescription(value as ConstructorParameters<typeof RTCSessionDescription>[0]));const a=await pc.createAnswer();await pc.setLocalDescription(a);return {type:a.type,sdp:a.sdp}},
      receiveAnswer:async value=>{await pc.setRemoteDescription(new RTCSessionDescription(value as ConstructorParameters<typeof RTCSessionDescription>[0]))},
      ice:async value=>{await pc.addIceCandidate(new RTCIceCandidate(value as ConstructorParameters<typeof RTCIceCandidate>[0]))},
     }
    }catch(e){pc.close();stream.getTracks().forEach(t=>t.stop());throw e}
   }})
   controller.current=pilot;pilot.watchCalls();setEnabled(true);setState({phase:'idle',message:'Select a test theme.'})
   if(incoming){void pilot.acceptIncoming(incoming)}else if(/^[a-zA-Z0-9_-]{1,80}$/.test(requested)){setConnectionId(requested);void pilot.callConnection(requested)}else if(themes.some(([id])=>id===theme)){void pilot.start(theme)}
  }catch{if(alive)setState({phase:'ended',message:'Edge pilot is disabled.'})}
  }
  void initialize()
  const sub=AppState.addEventListener('change',s=>{if(s==='active')controller.current?.onForeground();else controller.current?.onBackground()})
  return()=>{alive=false;sub.remove();controller.current?.dispose();controller.current=null}
 },[requested,theme,incoming])
 return <SafeAreaView style={styles.root}><ScrollView contentContainerStyle={styles.content}>
  <Brandmark size={56}/><Text style={styles.note}>Controlled video preview</Text><Text style={styles.title}>Vibe Room</Text>
  <Text style={styles.note}>Controlled test accounts only. No chat. Existing test Connections can call each other. Vibe activities are under test. Relay-only connectivity test; approved TURN configuration required.</Text>
  <Text accessibilityLiveRegion="polite" style={styles.text}>{state.message}</Text>
  {enabled&&state.phase==='idle'&&themes.map(([id,label])=><View key={id}><PilotButton label={label} onPress={()=>void controller.current?.start(id)}/></View>)}
  {enabled&&state.phase==='idle'&&<><Text style={styles.note}>Existing test Connection ID</Text><TextInput accessibilityLabel="Connection ID" autoCapitalize="none" value={connectionId} onChangeText={setConnectionId} style={[styles.text,{borderWidth:1,borderColor:colors.border,padding:12}]}/><PilotButton label="Call Connection" disabled={!connectionId.trim()} onPress={()=>void controller.current?.callConnection(connectionId.trim())}/></>}
  {state.phase==='incoming'&&<><PilotButton label="Answer call" onPress={()=>void controller.current?.answerCall(true)}/><PilotButton label="Decline" onPress={()=>void controller.current?.answerCall(false)}/></>}
  {state.phase==='calling'&&<PilotButton label="Cancel call" onPress={()=>void controller.current?.cancelCall()}/>}
  {state.phase==='offered'&&state.invitation&&<><Text style={styles.text}>{state.invitation.sharedInterests.join(', ')}</Text><PilotButton label={state.invitation.accepted?'Accepted':'Accept introduction'} onPress={()=>void controller.current?.answer(true)} disabled={state.invitation.accepted}/><PilotButton label="Decline" onPress={()=>void controller.current?.answer(false)}/></>}
  {state.phase==='introduced'&&<PilotButton label="Start video when both agree" onPress={()=>controller.current?.confirm()}/>}
  {local&&<RTCView streamURL={local.toURL()} style={styles.video} objectFit="cover" mirror/>}
  {remote&&<RTCView streamURL={remote.toURL()} style={styles.video} objectFit="cover"/>}
  {state.phase==='live'&&<><PilotButton label={state.muted?'Unmute':'Mute'} onPress={()=>controller.current?.toggleMute()}/><PilotButton label={state.cameraOff?'Turn camera on':'Turn camera off'} onPress={()=>controller.current?.toggleCamera()}/><PilotButton label="Switch camera" disabled={!!state.cameraOff} onPress={()=>controller.current?.switchCamera()}/></>}
  {state.phase==='live'&&!state.directCall&&<View style={{gap:8,borderWidth:1,borderColor:colors.border,padding:12,borderRadius:12}}><Text style={styles.text}>Room chat</Text><Text style={styles.note}>Messages disappear when the call ends.</Text>{state.roomMessages?.slice(-10).map(m=><Text key={m.id} style={styles.text}>{m.mine?'You':'Your partner'}: {m.content}</Text>)}<TextInput accessibilityLabel="Room message" maxLength={1000} value={roomDraft} onChangeText={setRoomDraft} style={[styles.text,{borderWidth:1,borderColor:colors.border,padding:12}]}/><PilotButton label="Send" disabled={!roomDraft.trim()} onPress={()=>{if(controller.current?.sendRoomChat(roomDraft))setRoomDraft('')}}/></View>}
  {state.peerUserId&&<><PilotButton label="Report person" disabled={safetyBusy||reported} onPress={()=>setReportOpen(true)}/><PilotButton label="Block person" disabled={safetyBusy||blocked} onPress={()=>Alert.alert('Block this person?','Your Connection and conversation will be removed.',[{text:'Cancel',style:'cancel'},{text:'Block',style:'destructive',onPress:()=>void safetyAction('block')}])}/></>}
  <ReportModal visible={reportOpen} onClose={()=>setReportOpen(false)} onSubmit={reason=>void safetyAction('report',reason)}/>
  {state.vibe?.completed&&<Text style={styles.text}>Both approved the shared creation.</Text>}
  {state.vibe?.completed&&!state.connectionId&&<PilotButton label={state.vibeRecorded?'Vibe recorded · waiting for mutual interest':'Vibe privately'} onPress={()=>controller.current?.tapVibe()}/>}
  {state.vibeError&&<Text style={styles.note}>{state.vibeError}</Text>}
  {state.connectionId&&<PilotButton label="Connection saved · Open Connection" onPress={()=>router.push({pathname:'/connections/[connectionId]',params:{connectionId:state.connectionId!}})}/>}
  {enabled&&state.phase!=='ended'&&<PilotButton label="End session" onPress={()=>controller.current?.leave()}/>}
  <PilotButton label="Return to regular Meetopia" onPress={()=>router.replace('/sessions')}/>
 </ScrollView>{state.vibe&&<VibeRounds room={state.vibe} roomError={state.vibeError} onAnswer={choice=>controller.current?.answerVibe(choice)} onNext={()=>controller.current?.nextVibe()} onContribute={choice=>controller.current?.contributeVibe(choice)} onApprove={()=>controller.current?.approveVibe()}/>}</SafeAreaView>
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:colors.bg},content:{padding:20,gap:14},title:{fontFamily:displayFamily,fontSize:28,fontWeight:'700',color:colors.textPrimary},note:{color:colors.textSecondary,fontSize:13},text:{color:colors.textPrimary,fontSize:16},button:{backgroundColor:colors.brandPurple,padding:14,borderRadius:12},video:{height:220,width:'100%',backgroundColor:'#000'}})
