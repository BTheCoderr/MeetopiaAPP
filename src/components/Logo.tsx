'use client'
import Link from 'next/link'
import Image from 'next/image'

interface LogoProps {
  className?: string
  stacked?: boolean
  onClick?: () => void
}

export default function Logo({ className = '', stacked = false, onClick }: LogoProps) {
  const size = stacked ? 76 : 36
  return (
    <Link href="/" aria-label="Meetopia home" onClick={onClick}
      className={`font-display flex items-center justify-center leading-none tracking-[-0.03em] ${stacked ? 'flex-col gap-3 text-[1.85rem]' : 'gap-2.5 text-[1.7rem]'} ${className}`}>
      <Image unoptimized src="/brandmark.png" alt="" width={size} height={size} className="shrink-0 rounded-[25%]" />
      <span><span className="text-signal">Meet</span>opia</span>
    </Link>
  )
}
