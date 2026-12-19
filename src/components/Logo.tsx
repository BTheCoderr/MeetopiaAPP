'use client'
import Link from 'next/link'

interface LogoProps {
  className?: string
}

export default function Logo({ className = '' }: LogoProps) {
  return (
    <Link 
      href="/" 
      className={`font-display block text-center text-[1.7rem] leading-none tracking-[-0.03em] text-ink ${className}`}
    >
      <span className="text-signal">Meet</span>
      <span>opia</span>
    </Link>
  )
} 