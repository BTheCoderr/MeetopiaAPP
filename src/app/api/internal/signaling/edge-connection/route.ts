import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { edgeSecret, sameSecret, bindEdgeSession, edgeAccountAllowlisted } from '@/lib/edgeAuth'
const headers = { 'Cache-Control': 'no-store' }
const denied = (status = 403) => NextResponse.json({ error: 'Connection unavailable' }, { status, headers })
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v)
export async function POST(request: NextRequest) {
 const key = edgeSecret()
 if (!key || process.env.EDGE_DIRECT_CALL_ENABLED !== 'true') return denied(404)
 if (!sameSecret(request.headers.get('authorization') || '', 'Bearer ' + key)) return denied(401)
 let b
 try { const raw = await request.text(); if (raw.length > 8192) return denied(413); b = JSON.parse(raw) } catch { return denied(400) }
 if (!b || !validId(b.connectionId) || !validId(b.userId) || !Number.isSafeInteger(b.version) || b.version < 0 || typeof b.sessionBinding !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(b.sessionBinding)) return denied(400)
 if (!edgeAccountAllowlisted(b.userId)) return denied()
 try {
  const result = await prisma.$transaction(async tx => {
   const record = await tx.connection.findFirst({where:{id:b.connectionId,OR:[{userAId:b.userId},{userBId:b.userId}]},select:{id:true,userAId:true,userBId:true}})
   if (!record) return null
   const peerId = record.userAId === b.userId ? record.userBId : record.userAId
   if (peerId === b.userId || !edgeAccountAllowlisted(peerId)) return null
   const users = await tx.user.findMany({where:{id:{in:[b.userId,peerId]}},select:{id:true,moderationStatus:true,moderationVersion:true,adultConfirmedAt:true,sessions:{where:{expiresAt:{gt:new Date()}},select:{id:true,expiresAt:true},take:101}}})
   if (users.length !== 2 || users.some(u=>u.moderationStatus !== 'ACTIVE' || !u.adultConfirmedAt)) return null
   const me = users.find(u=>u.id===b.userId)
   if (!me || me.moderationVersion!==b.version || me.sessions.length>100 || !me.sessions.some(s=>s.expiresAt.getTime()>Date.now()&&sameSecret(bindEdgeSession(key,b.userId,s.id),b.sessionBinding))) return null
   if (await tx.block.findFirst({where:{OR:[{blockerId:b.userId,blockedId:peerId},{blockerId:peerId,blockedId:b.userId}]},select:{id:true}})) return null
   if(b.op===undefined)return {connectionId:record.id,peerId}
   if(process.env.EDGE_THREAD_ENABLED!=='true')return null
   const peer=users.find(u=>u.id===peerId)
   if(!peer)return null
   const pair={OR:[{senderId:b.userId,receiverId:peerId},{senderId:peerId,receiverId:b.userId}]}
   const select={id:true,content:true,createdAt:true,readAt:true,senderId:true,receiverId:true} as const
   if(b.op==='snapshot'){
    const messages=await tx.message.findMany({where:pair,select,orderBy:[{createdAt:'desc'},{id:'desc'}],take:100})
    return {connectionId:record.id,peerId,messages:messages.reverse()}
   }
   if(b.op==='message'){
    if(!validId(b.messageId))return null
    const message=await tx.message.findFirst({where:{id:b.messageId,senderId:b.userId,receiverId:peerId},select})
    return message?{connectionId:record.id,peerId,message}:null
   }
   if(b.op==='read'){
    if(!Array.isArray(b.messageIds)||b.messageIds.length>100||!b.messageIds.every(validId))return null
    const readMessages=await tx.message.findMany({where:{id:{in:b.messageIds},senderId:peerId,receiverId:b.userId,readAt:{not:null}},select:{id:true,readAt:true}})
    return {connectionId:record.id,peerId,readMessages}
   }
   if(b.op==='presence'){
    const person=await tx.user.findUnique({where:{id:peerId},select:{lastSeenAt:true}})
    return {connectionId:record.id,peerId,online:Boolean(person?.lastSeenAt&&Date.now()-person.lastSeenAt.getTime()<45000&&peer.sessions.length>0)}
   }
   if(b.op==='heartbeat'){
    await tx.user.update({where:{id:b.userId},data:{lastSeenAt:new Date()}})
    return {connectionId:record.id,peerId}
   }
   return null
  },{isolationLevel:'RepeatableRead'})
  return result?NextResponse.json(result,{headers}):denied()
 } catch {return denied(503)}
}
