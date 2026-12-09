'use client'
import Link from 'next/link'
import Image from 'next/image'

interface LogoProps {
  className?: string
  stacked?: boolean
  onClick?: () => void
  /** Paper uses brand violet. Night uses the lighter signal violet so the word stays readable. */
  tone?: 'paper' | 'night'
}

export default function Logo({ className = '', stacked = false, onClick, tone = 'paper' }: LogoProps) {
  const size = stacked ? 76 : 36
  const accent = tone === 'night' ? 'text-signal' : 'text-brand'
  return (
    <Link href="/" aria-label="Meetopia home" onClick={onClick}
      className={`font-display flex items-center justify-center leading-none tracking-[-0.03em] ${stacked ? 'flex-col gap-3 text-[1.85rem]' : 'gap-2.5 text-[1.7rem]'} ${className}`}>
      <Image unoptimized src="/brandmark.png" alt="" width={size} height={size} className="shrink-0 rounded-[25%]" />
      <span><span className={accent}>Meet</span>opia</span>
    </Link>
  )
}
