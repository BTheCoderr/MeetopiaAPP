import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { edgeSecret, sameSecret, bindEdgeSession, edgeAccountAllowlisted } from '@/lib/edgeAuth'
import { validateCreation } from '@/lib/sharedCreation'
const headers = { 'Cache-Control': 'no-store' }
const deny = (status = 403) => NextResponse.json({ error: 'Connection unavailable' }, { status, headers })
type Identity = { id: string; accountVersion: number; sessionBinding: string }
function valid(v: unknown): v is Identity {
  if (!v || typeof v !== 'object') return false
  const i = v as Identity
  return typeof i.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(i.id) && Number.isSafeInteger(i.accountVersion) && i.accountVersion >= 0 && typeof i.sessionBinding === 'string' && /^[A-Za-z0-9_-]{43}$/.test(i.sessionBinding)
}
// Trusted Worker only. Never accept a browser's claim of mutual consent.
export async function POST(request: NextRequest) {
  const key = edgeSecret()
  if (!key || process.env.EDGE_MUTUAL_VIBE_ENABLED !== 'true') return deny(404)
  if (!sameSecret(request.headers.get('authorization') || '', 'Bearer ' + key)) return deny(401)
  let body: unknown
  try { const raw = await request.text(); if (raw.length > 8192) return deny(413); body = JSON.parse(raw) } catch { return deny(400) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return deny(400)
  const b = body as { members?: unknown[]; creation?: unknown }
  const creation = validateCreation(b.creation)
  if (!Array.isArray(b.members) || b.members.length !== 2 || !b.members.every(valid) || !creation) return deny(400)
  const members = b.members as Identity[]
  if (members[0].id === members[1].id || !members.every(i => edgeAccountAllowlisted(i.id))) return deny()
  const [userAId,userBId] = members.map(i => i.id).sort()
  try {
    const result = await prisma.$transaction(async tx => {
      for (const i of members) {
        const u = await tx.user.findUnique({ where:{id:i.id}, select:{moderationStatus:true,moderationVersion:true,adultConfirmedAt:true,sessions:{where:{expiresAt:{gt:new Date()}},select:{id:true,expiresAt:true},take:101}} })
        if (!u || u.moderationStatus !== 'ACTIVE' || u.moderationVersion !== i.accountVersion || !u.adultConfirmedAt || u.sessions.length > 100 || !u.sessions.some(s=>s.expiresAt.getTime()>Date.now() && sameSecret(bindEdgeSession(key,i.id,s.id),i.sessionBinding))) return null
      }
      if (await tx.block.findFirst({where:{OR:[{blockerId:userAId,blockedId:userBId},{blockerId:userBId,blockedId:userAId}]},select:{id:true}})) return null
      for (const [senderId,receiverId] of [[userAId,userBId],[userBId,userAId]]) await tx.vibe.upsert({where:{senderId_receiverId:{senderId,receiverId}},update:{},create:{senderId,receiverId}})
      const connection = await tx.connection.upsert({where:{userAId_userBId:{userAId,userBId}},update:{},create:{userAId,userBId},select:{id:true}})
      await tx.sharedCreation.upsert({where:{connectionId:connection.id},create:{connectionId:connection.id,...creation},update:{}})
      return connection
    }, {isolationLevel:'Serializable'})
    return result ? NextResponse.json({connectionId:result.id},{headers}) : deny()
  } catch { return deny(503) }
}
