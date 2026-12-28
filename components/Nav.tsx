'use client'
import Link from 'next/link'
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import config from '@/config'
import theme from '@/theme'
import { openWalkthroughWizard } from '@/components/WalkthroughWizard'
import { useSiteConfig, type PageKey } from '@/lib/site-config'

// 📋 TEMPLATE — nav structure stays the same for every customer
// 🔧 Property name font comes from theme.ts

const navLinks = [
  { key: 'gallery',     href: '/gallery',      label: 'Gallery' },
  { key: 'theLand',     href: '/our-story',    label: 'The Land' },
  { key: 'ourFamily',   href: '/our-family',   label: 'Our Family' },
  { key: 'orchard',     href: '/orchard',      label: 'Orchard' },
  { key: 'water',       href: '/water',        label: 'Water' },
  { key: 'wildlife',    href: '/wildlife',     label: 'Wildlife' },
  { key: 'maps',        href: '/maps',         label: 'Maps' },
  { key: 'calendar',    href: '/calendar',     label: 'Calendar' },
  { key: 'theArea',     href: '/the-area',     label: 'The Area' },
  { key: 'vault',       href: '/vault',        label: 'Owner Vault' },
  { key: 'ownerReadme', href: '/owner-readme', label: 'Owner Notes' },
]

export default function Nav() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const { settings } = useSiteConfig()
  const isHome = pathname === '/'
  const currentPage = navLinks.find(link => link.href === pathname)
  const enabledLinks = navLinks.filter(
    (link) => settings.enabledPages[link.key as PageKey]
  )
  return (
    <>
      <nav className="bg-primary text-white px-6 py-4 flex items-center justify-between">
        <Link href="/"
          className="text-2xl tracking-wide text-white hover:opacity-80 transition"
          style={{ fontFamily: theme.headingFont }}>
          {settings.propertyName}
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              openWalkthroughWizard()
            }}
            className="text-xs px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 transition flex items-center gap-1.5"
            aria-label="Open site walkthrough guide"
          >
            <span>🧭</span>
            <span className="hidden sm:inline">Guide</span>
          </button>
          <button
            onClick={() => setOpen(!open)}
            className="p-2 rounded hover:bg-white/10 transition"
            aria-label="Menu"
          >
            {open ? (
              <span className="text-2xl font-light">✕</span>
            ) : (
              <span className="text-2xl">☰</span>
            )}
          </button>
        </div>
      </nav>
      {!isHome && (
        <div className="bg-white border-b border-light px-6 py-3 flex items-center gap-2">
          <Link href="/" className="text-sm font-medium text-primary hover:underline">
            ← Home
          </Link>
          {currentPage && (
            <>
              <span className="text-dark opacity-30">/</span>
              <span className="text-sm text-dark opacity-70">{currentPage.label}</span>
            </>
          )}
        </div>
      )}
      {open && (
        <div className="bg-primary text-white py-4 shadow-lg">
          <ul className="max-w-3xl mx-auto px-6 flex flex-col gap-1">
            {enabledLinks.map((link) => {
              const page = config.pages[link.key as keyof typeof config.pages]
              const isActive = pathname === link.href
              return (
                <li key={link.key}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between py-3 border-b border-white/10 hover:opacity-100 transition ${isActive ? 'opacity-100 font-semibold' : 'opacity-70'}`}
                  >
                    <span>{page.emoji} {link.label}</span>
                    <div className="flex items-center gap-2">
                      {page.private && (
                        <span className="text-xs opacity-50">private</span>
                      )}
                      {isActive && (
                        <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">here</span>
                      )}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </>
  )
}
