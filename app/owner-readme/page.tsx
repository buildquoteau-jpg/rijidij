import Nav from '@/components/Nav'
import PrivateGate from '@/components/PrivateGate'
import config from '@/config'

// 🔧 REPLACE with actual credentials before handover
const ownerNotes = {
  gmail: {
    address: 'propertyname@gmail.com',
    hint: 'Password hint goes here',
  },
  github: {
    repoUrl: 'https://github.com/username/repo-name',
    username: 'github-username',
  },
  cloudflare: {
    dashboardUrl: 'https://dash.cloudflare.com',
    workerName: 'rijidij',
    d1Database: 'rijidij-db',
    r2Bucket: 'rijidij-photos',
  },
  domain: {
    registrar: 'Cloudflare Registrar',
    domainName: 'propertydomain.com.au',
    loginUrl: 'https://dash.cloudflare.com',
    username: 'propertyname@gmail.com',
    hint: 'Password hint goes here',
    renewsOn: 'Month Year',
  },
  sitePassword: {
    hint: 'Password hint for the site login',
  },
  notes: `Add any extra notes here about this specific setup.
Things to remember, quirks, who set it up, when.`,
  southwestStoryContact: 'your@email.com',
}

export default function OwnerReadmePage() {
  return (
    <PrivateGate pageName="Owner Notes">
      <main className="min-h-screen bg-light">
        <Nav />

        <div className="bg-primary text-white px-6 py-10">
          <div className="max-w-3xl mx-auto">
            <div className="text-4xl mb-3">🔑</div>
            <h1 className="text-3xl font-bold">Owner Notes</h1>
            <p className="mt-2 opacity-75">Credentials, accounts and handover information</p>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">

          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-800 text-sm">
            🔒 This page is private. Keep this information secure and do not share the link.
          </div>

          <Section title="Gmail Account" emoji="📧">
            <Field label="Email" value={ownerNotes.gmail.address} />
            <Field label="Password hint" value={ownerNotes.gmail.hint} />
          </Section>

          <Section title="GitHub" emoji="💾">
            <Field label="Username" value={ownerNotes.github.username} />
            <Field label="Repo" value={ownerNotes.github.repoUrl} isLink />
          </Section>

          <Section title="Cloudflare (Hosting, Database & Photos)" emoji="☁️">
            <Field label="Dashboard" value={ownerNotes.cloudflare.dashboardUrl} isLink />
            <Field label="Worker" value={ownerNotes.cloudflare.workerName} />
            <Field label="D1 Database" value={ownerNotes.cloudflare.d1Database} />
            <Field label="R2 Photo Bucket" value={ownerNotes.cloudflare.r2Bucket} />
          </Section>

          <Section title="Domain Name" emoji="🌐">
            <Field label="Domain" value={ownerNotes.domain.domainName} />
            <Field label="Registrar" value={ownerNotes.domain.registrar} />
            <Field label="Login" value={ownerNotes.domain.loginUrl} isLink />
            <Field label="Username" value={ownerNotes.domain.username} />
            <Field label="Password hint" value={ownerNotes.domain.hint} />
            <Field label="Renews" value={ownerNotes.domain.renewsOn} />
          </Section>

          <Section title="Site Login" emoji="🔐">
            <Field label="Password hint" value={ownerNotes.sitePassword.hint} />
          </Section>

          {ownerNotes.notes && (
            <Section title="Notes" emoji="📝">
              <p className="text-sm text-dark opacity-70 whitespace-pre-line">{ownerNotes.notes}</p>
            </Section>
          )}

          <Section title="Southwest Story Support" emoji="🌿">
            <Field label="Email" value={ownerNotes.southwestStoryContact} />
            <p className="text-sm text-dark opacity-50 mt-2">
              Get in touch if you need help with your website or want to add new features.
            </p>
          </Section>

        </div>

        <footer className="text-center text-sm text-dark opacity-40 py-8 border-t border-light">
          <p>{config.propertyName} · {config.location.region}</p>
          <p className="mt-1 opacity-50 text-xs">
            <a href="/faq" className="underline">FAQ</a>
            {' · '}
            <a href="/privacy-policy" className="underline">Privacy Policy</a>
            {' · '}
            <a href="/disclaimer" className="underline">Disclaimer</a>
          </p>
        </footer>

      </main>
    </PrivateGate>
  )
}

function Section({ title, emoji, children }: { title: string, emoji: string, children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
      <h2 className="text-lg font-semibold text-dark mb-4">{emoji} {title}</h2>
      <div className="space-y-3">{children}</div>
    </div>
  )
}

function Field({ label, value, isLink }: { label: string, value: string, isLink?: boolean }) {
  return (
    <div className="flex items-start gap-4">
      <span className="text-sm text-dark opacity-40 w-32 flex-shrink-0">{label}</span>
      {isLink ? (
        <a href={value} target="_blank" rel="noopener noreferrer"
          className="text-sm text-primary underline break-all">{value}</a>
      ) : (
        <span className="text-sm text-dark font-medium break-all">{value}</span>
      )}
    </div>
  )
}
