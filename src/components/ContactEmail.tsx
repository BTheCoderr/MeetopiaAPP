import { SUPPORT_EMAIL } from '@/lib/site'

export default function ContactEmail() {
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="text-violet-300 hover:underline">
      {SUPPORT_EMAIL}
    </a>
  )
}
