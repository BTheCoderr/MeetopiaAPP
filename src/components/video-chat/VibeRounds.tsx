'use client'
import type { VibeRoomState } from '@/lib/vibeRoom'

export default function VibeRounds({ room, onAnswer, onNext, onContribute, onApprove }: {
  room: VibeRoomState | null
  onAnswer: (choice: string) => void
  onNext: () => void
  onContribute: (choice: string) => void
  onApprove: () => void
}) {
  if (!room) return null
  const options = room.round?.options || []
  const labelFor = (id: string) => options.find(o => o.id === id)?.label || 'Answered'
  const bridge = room.bridge
  return <section aria-label="Meetopia Vibe Room" className="fixed left-4 right-4 top-20 z-[65] mx-auto max-w-md rounded-lg border border-white/15 bg-night-raised/95 p-5 text-white shadow-2xl backdrop-blur-xl sm:left-auto sm:right-6">
    <p className="text-sm font-medium text-white/65">{room.themeTitle} · {room.completed ? 'Shared' : `${room.index + 1} of ${room.total}`}</p>
    {room.completed ? <>
      <h2 className="font-display mt-2 text-3xl">You made something together.</h2>
      <p className="mt-3 text-sm leading-6 text-white/75">Both approved your shared adventure. Privately choose Vibe when you're ready. Only mutual interest creates a Connection and saves your joint idea.</p>
    </> : <>
      <h2 className="font-display mt-2 text-3xl">{room.round?.title}</h2>
      <p className="mt-1 text-xs text-violet-200/80">{room.round?.subtitle}</p>
      <p className="mt-4 text-lg font-semibold leading-7">{room.round?.prompt}</p>
      {bridge ? <>
        <p className="mt-5 text-sm font-semibold text-[#9AA8F2]">Your contribution: {bridge.role === 'activity' ? 'the activity' : 'the setting'}</p>
        <div className="mt-3 space-y-2">{bridge.options.map(option =>
          <button key={option.id} type="button" aria-pressed={bridge.myChoice === option.id} onClick={() => onContribute(option.id)} className={`min-h-12 w-full rounded-md border px-3 text-left text-sm font-semibold ${bridge.myChoice === option.id ? 'border-white/40 bg-white/15' : 'border-white/15 bg-white/5'}`}>{bridge.myChoice === option.id ? '✓ ' : '+ '}{option.label}</button>
        )}</div>
        {bridge.waitingForPartner && <p className="mt-3 text-sm text-white/70">Your idea is private until both participants contribute.</p>}
        {bridge.proposalLabels && <div className="mt-5 rounded-lg border border-white/15 bg-white/5 p-4">
          <p className="text-sm font-medium text-white/70">What you made together</p>
          <h3 className="font-display mt-2 text-2xl">{bridge.proposalLabels.activity}</h3>
          <p className="mt-2 text-sm">{bridge.proposalLabels.setting}</p>
          <p className="mt-3 text-xs leading-5 text-violet-100/70">Either person can revise their contribution. A change clears previous approvals.</p>
          <button type="button" disabled={bridge.approved} onClick={onApprove} className="btn mt-4 w-full disabled:opacity-50">{bridge.approved ? 'Approved · waiting for them…' : 'Approve and share if we both Vibe'}</button>
          {bridge.otherApproved && <p className="mt-2 text-xs text-violet-200">They approved this version. It's still your choice.</p>}
        </div>}
      </> : <>
        {options.length > 0 && <div className="mt-4 space-y-2">
          {options.map(option => <button key={option.id} type="button" aria-pressed={room.myChoice === option.id} disabled={room.myChoice !== null || room.revealed} onClick={() => onAnswer(option.id)} className={`min-h-12 w-full rounded-md border px-3 text-left text-sm font-semibold disabled:opacity-70 ${room.myChoice === option.id ? 'border-white/40 bg-white/15' : 'border-white/15 bg-white/5'}`}>{option.label}</button>)}
          {room.waitingForAnswer && <p className="text-sm text-white/70">Your answer stays private until they choose.</p>}
          {room.revealed && room.reveal && <div className="mt-3 rounded-md bg-white/10 p-3"><p className="mb-2 text-sm font-medium text-white/70">The reveal</p>{room.reveal.map(entry => <p key={entry.label} className="text-sm">{entry.label}: {labelFor(entry.choice)}</p>)}</div>}
        </div>}
        <button type="button" disabled={room.ready || (options.length > 0 && !room.revealed)} onClick={onNext} className="btn mt-5 w-full disabled:opacity-45">{room.waitingForPartner ? 'Ready · waiting for them…' : room.index === 2 ? 'Create something together' : 'Ready for next round'}</button>
      </>}
    </>}
  </section>
}
