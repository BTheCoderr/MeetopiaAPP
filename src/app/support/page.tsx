import type { Metadata } from 'next'
import LegalPage from '@/components/LegalPage'
import ContactEmail from '@/components/ContactEmail'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Support — Meetopia',
  description: 'Get help with Meetopia introductions, Vibe Rooms, and safety.',
}

export default function SupportPage() {
  return (
    <LegalPage
      title="Support & Contact"
      intro={
        <p>
          Need help with Meetopia? We&apos;re here for technical issues, safety concerns, and App
          Store review questions.
        </p>
      }
      sections={[
        {
          title: 'Contact us',
          body: (
            <p>
              Email: <ContactEmail />
              <br />
              We aim to respond within <strong>2 business days</strong>.
            </p>
          ),
        },
        {
          title: 'Safety & reporting',
          body: (
            <p>
              For in-app harassment or inappropriate behavior, use <strong>Report</strong> during a
              Vibe Room. For urgent danger, contact local emergency services first. Learn
              more on our{' '}
              <Link href="/safety" className="text-violet-300 hover:underline">
                Safety &amp; Reporting
              </Link>{' '}
              page.
            </p>
          ),
        },
        {
          title: 'Common questions',
          body: (
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Why does Meetopia need camera and microphone?</strong> For live video
                Vibe Rooms with other members. See our{' '}
                <Link href="/privacy" className="text-violet-300 hover:underline">
                  Privacy Policy
                </Link>
                .
              </li>
              <li>
                <strong>I didn&rsquo;t get the password reset email.</strong> It can take a few
                minutes. Check your spam or junk folder and mark it &ldquo;Not spam&rdquo;. Links expire after
                30 minutes, and asking again within those 30 minutes doesn&rsquo;t send a second email.
              </li>
              <li>
                <strong>How do I delete my account?</strong> In the app: Settings → Delete your
                account. On the web: Account → Delete account. Both ask for your password and remove
                your account, Chemistry Passport, Connections and messages.
              </li>
              <li>
                <strong>How does a Vibe Session work?</strong> Choose a themed Vibe Session, accept an
                introduction to someone who chose the same theme and shares an interest, then play
                through the Vibe Room rounds and The Bridge together. Video starts only after you
                both accept, and a Connection is saved only if you both send a Vibe.
              </li>
              <li>
                <strong>App Review:</strong> Meetopia has no demo mode or simulated members. Every
                introduction is between two real signed-in adults, so a live review needs two
                devices and two accounts. Email us to arrange a live test window and reviewer
                accounts.
              </li>
            </ul>
          ),
        },
        {
          title: 'Policies',
          body: (
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <Link href="/privacy" className="text-violet-300 hover:underline">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-violet-300 hover:underline">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/community-guidelines" className="text-violet-300 hover:underline">
                  Community Guidelines
                </Link>
              </li>
            </ul>
          ),
        },
      ]}
    />
  )
}
