'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import config from '@/config'

const STORAGE_KEY = 'sws_walkthrough_seen_v1'
export const OPEN_WALKTHROUGH_EVENT = 'sws:open-walkthrough'

interface WizardStep {
  emoji: string
  badge: string
  title: string
  description: string
  highlights: string[]
  tip: string
  href?: string
  hrefLabel?: string
}

const STEPS: WizardStep[] = [
  {
    emoji: '🌿',
    badge: 'Welcome',
    title: 'Your Private Property Website & Vault',
    description:
      'This website is a living record of your land — its stories, water, trees, wildlife, maps, quotes, and manuals. It is private by default and hidden from Google so only people you choose can see it.',
    highlights: [
      'Everything lives in your own Cloudflare account (free tier hosting, database & 10 GB photo storage).',
      'Public pages can be shared with family and visitors; private pages stay locked behind your owner login.',
      'Reopen this walkthrough anytime by clicking the 🧭 Guide button in the top bar.',
    ],
    tip: 'Use the menu (☰) in the top-right corner or the tiles on the Home page to jump to any section.',
    href: '/',
    hrefLabel: 'View Home Page',
  },
  {
    emoji: '🔒',
    badge: 'Owner Access',
    title: 'Lock Icon & In-Page Edit Sidebar',
    description:
      'There is no separate admin dashboard to remember. Every editable page has a round lock button in the bottom-right corner.',
    highlights: [
      'Click 🔒 in the bottom-right corner and sign in with your owner email and password.',
      'Once signed in, the lock turns into ✏️ — click it on any page to slide out edit fields for that exact page.',
      'You can change your password anytime from the bottom of the Edit Sidebar.',
    ],
    tip: 'On the Home page, the Edit Sidebar lets you upload your hero banner photo, add a caption, and adjust the crop position.',
  },
  {
    emoji: '✨',
    badge: 'Quick Capture',
    title: 'Vault Drop: Snap, Share, or Speak Notes',
    description:
      'When you are signed in, a gold ✨ Vault Drop button appears beside the edit button on every page — designed for quick capture while walking the property.',
    highlights: [
      '📷 Orchard or grove photo → automatically filed to the Orchard page.',
      '🎉 Family BBQ or milestone photo → added to The Land timeline with the photo attached.',
      '🧾 Quote, invoice, or pump manual → filed privately in the Owner Vault with amounts & phone numbers extracted.',
      '🎙️ Speak Note → records your voice, transcribes it, and logs bore readings, sightings, or reminders.',
    ],
    tip: 'Privacy first: every item dropped into the Vault defaults to Private. Tap "Make photo public" only when you want visitors to see it.',
    href: '/vault/share',
    hrefLabel: 'Open Quick Share Page',
  },
  {
    emoji: '🗄️',
    badge: 'Private Backend',
    title: 'Owner Vault: Quotes, Gear & Tradies',
    description:
      'The Owner Vault is your private back-office for everything you normally lose in drawers, emails, or gloveboxes.',
    highlights: [
      '🗄️ Vault & Quotes: Searchable store for tank quotes, pump invoices, manuals, photos, and voice notes — re-route items or toggle Public/Private in one tap.',
      '⚙️ Equipment Register: Track pumps, tanks, retic controllers, tractors, model numbers, suppliers, and warranties.',
      '📞 Trusted Tradies: Keep local bore mechanics, plumbers, sparkies, and arborists with one-tap phone links.',
      '🧠 Agent Memory: Inspect, add, or delete facts your farm assistants have learned.',
    ],
    tip: 'Always locked behind your owner login — visitors can never view Vault files, tradie numbers, or quotes.',
    href: '/vault',
    hrefLabel: 'Open Owner Vault',
  },
  {
    emoji: '🤖',
    badge: 'Living Experts',
    title: 'Page-Embedded Specialist Farm Agents',
    description:
      'Each core farm page includes its own specialist assistant (visible when signed in) that reads your live records and gets smarter every time you chat or drop a document.',
    highlights: [
      '💧 Bore & Reticulation Specialist on /water — remembers your pump model, supplier, bore tech, and bore depth history.',
      '🍊 Orchardist on /orchard — tracks varieties (olives, citrus, stone fruit, almonds), harvests, and seasonal care.',
      '🦜 Bushland & Wildlife Steward on /wildlife — knows native species, sightings, and weed/pest care.',
      '🗄️ Vault Archivist on /vault — searches across all quotes, manuals, equipment, and contacts.',
    ],
    tip: 'Teach any specialist just by saying "Remember Mick at Capes Bore fixed our pump, 0412..." — every saved memory has a 1-tap Undo button.',
    href: '/water',
    hrefLabel: 'Try the Water Specialist',
  },
  {
    emoji: '💧',
    badge: 'Farm Logs',
    title: 'Water, Orchard & Wildlife Records',
    description:
      'Capture the rhythm of your land across seasons and years so nothing relies on memory alone.',
    highlights: [
      '💧 Water, Bore & Reticulation (/water): Log monthly bore depth readings, view historical tables, and see your water gear & bore contacts in one place.',
      '🍊 Orchard (/orchard): Keep your tree/grove list, timestamped orchard photos, seasonal jobs, and harvest log by year and month.',
      '🦜 Wildlife (/wildlife): Log bird and wildlife sightings (star threatened species like Black Cockatoos) and track pest species.',
    ],
    tip: 'You can backdate photos and log old paper records so decades of property history live in one timeline.',
    href: '/orchard',
    hrefLabel: 'Visit Orchard Page',
  },
  {
    emoji: '📷',
    badge: 'Stories & Photos',
    title: 'Gallery, The Land, Our Family & The Area',
    description:
      'Share the beauty and story of your property with family, friends, and future stewards of the land.',
    highlights: [
      '📷 Gallery (/gallery): Separate Public ("The Property") and Private ("Family & Private") photo sections — private photos are enforced on the server.',
      '🌿 The Land (/our-story): Stewardship timeline broken into historical chapters, now supporting milestone photos.',
      '📖 Our Family (/our-family) & 🌏 The Area (/the-area): Introduce the people who love this place and share local beaches, walks, and neighbour tips.',
    ],
    tip: 'Avoid publishing photos of unapproved structures or sensitive property boundaries on public sections.',
    href: '/our-story',
    hrefLabel: 'Visit The Land Timeline',
  },
  {
    emoji: '🗺️',
    badge: 'Private Planning',
    title: 'Maps, Calendar & Owner Handover Notes',
    description:
      'Keep sensitive operational information locked down yet effortless to find when you need it — or when handing the property on one day.',
    highlights: [
      '🗺️ Maps (/maps): Private by default — upload irrigation zone layouts, reticulation valve maps, and property diagrams straight into R2.',
      '📅 Calendar (/calendar): Private reminders for firebreak inspections, shire rates, pump servicing, and visiting family.',
      '🔑 Owner Notes (/owner-readme): Private handover sheet listing your Cloudflare, GitHub, email, and domain registrar details.',
    ],
    tip: 'You are all set! Click 🧭 Guide in the top bar whenever you or a family member wants a refresher.',
    href: '/maps',
    hrefLabel: 'Visit Private Maps',
  },
]

export function openWalkthroughWizard() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_WALKTHROUGH_EVENT))
  }
}

export default function WalkthroughWizard() {
  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)

  useEffect(() => {
    const handleOpen = () => {
      setStepIndex(0)
      setOpen(true)
    }
    window.addEventListener(OPEN_WALKTHROUGH_EVENT, handleOpen)

    try {
      const seen = window.localStorage.getItem(STORAGE_KEY)
      if (!seen) {
        // Delay slightly so initial page paint feels calm
        const timer = window.setTimeout(() => setOpen(true), 600)
        return () => {
          window.clearTimeout(timer)
          window.removeEventListener(OPEN_WALKTHROUGH_EVENT, handleOpen)
        }
      }
    } catch {
      // Ignore storage errors in private browsing
    }

    return () => {
      window.removeEventListener(OPEN_WALKTHROUGH_EVENT, handleOpen)
    }
  }, [])

  const closeWizard = () => {
    setOpen(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // ignore
    }
  }

  if (!open) return null

  const step = STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === STEPS.length - 1
  const progressPct = Math.round(((stepIndex + 1) / STEPS.length) * 100)

  return (
    <div
      className="fixed inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkthrough-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-primary text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-2xl flex-shrink-0">{step.emoji}</span>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider opacity-75">
                {config.propertyName} · Step {stepIndex + 1} of {STEPS.length} · {step.badge}
              </p>
              <h2 id="walkthrough-title" className="font-semibold text-base sm:text-lg truncate">
                {step.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeWizard}
            className="text-white/70 hover:text-white text-xl flex-shrink-0"
            aria-label="Close walkthrough"
          >
            ✕
          </button>
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-light w-full">
          <div
            className="h-full bg-secondary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Step dots (jump directly to any section) */}
        <div className="px-6 pt-4 flex items-center gap-1.5 flex-wrap">
          {STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStepIndex(idx)}
              className={`text-[11px] px-2.5 py-1 rounded-full border transition ${
                idx === stepIndex
                  ? 'bg-primary text-white border-primary font-medium'
                  : 'bg-light/70 text-dark/60 border-light hover:border-primary/40 hover:text-dark'
              }`}
            >
              {s.emoji} {s.badge}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          <p className="text-sm text-dark/80 leading-relaxed">{step.description}</p>

          <ul className="space-y-2.5">
            {step.highlights.map((item) => (
              <li
                key={item}
                className="text-sm text-dark bg-light/70 border border-light rounded-xl px-3.5 py-2.5 leading-snug"
              >
                {item}
              </li>
            ))}
          </ul>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 leading-relaxed">
            <strong>💡 Tip:</strong> {step.tip}
          </div>

          {step.href && step.hrefLabel && (
            <div>
              <Link
                href={step.href}
                onClick={closeWizard}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline hover:opacity-80"
              >
                {step.hrefLabel} →
              </Link>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="border-t border-light px-6 py-4 flex items-center justify-between gap-3 bg-light/30">
          <button
            type="button"
            onClick={closeWizard}
            className="text-xs text-dark/50 hover:text-dark transition"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-light bg-white text-sm text-dark hover:border-primary/40 transition"
              >
                ← Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={closeWizard}
                className="px-5 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 transition"
              >
                Finish Tour ✓
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))}
                className="px-5 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 transition"
              >
                Next →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
