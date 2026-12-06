import MainLayout from '@/components/Layout/MainLayout'

interface Section {
  title: string
  body: React.ReactNode
}

interface LegalPageProps {
  title: string
  lastUpdated?: string
  intro?: React.ReactNode
  sections: Section[]
}

export default function LegalPage({ title, lastUpdated, intro, sections }: LegalPageProps) {
  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        <h1 className="font-display mb-2 text-4xl tracking-[-0.03em] text-ink">{title}</h1>
        {lastUpdated && (
          <p className="mb-6 text-sm text-mist">Last updated: {lastUpdated}</p>
        )}
        {intro && <div className="mb-8 space-y-3 text-ink-soft">{intro}</div>}
        <div className="space-y-8">
          {sections.map(section => (
            <section key={section.title}>
              <h2 className="mb-3 text-xl font-semibold text-ink">{section.title}</h2>
              <div className="space-y-3 leading-relaxed text-ink-soft">{section.body}</div>
            </section>
          ))}
        </div>
      </div>
    </MainLayout>
  )
}
