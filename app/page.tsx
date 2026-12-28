'use client'
import { useState, useEffect } from 'react'
import Nav from '@/components/Nav'
import Banner from '@/components/Banner'
import PageTile from '@/components/PageTile'
import EditSidebar from '@/components/EditSidebar'
import config from '@/config'
import theme from '@/theme'
import { getPageContent, savePageContent, uploadPhotoFile, type HomePageContent } from '@/lib/api'
import { useSiteConfig, type PageKey } from '@/lib/site-config'
import { useAuth } from '@/lib/auth'

interface TilePreview {
  imageUrl: string
  posX?: number
  posY?: number
  zoom?: number
}

// 📋 TEMPLATE — varied bento montage sizes; grid-flow-dense packs cleanly when pages are toggled off
// 👤 OWNER: Toggle any page on/off right inside the Home Edit Sidebar (✏️)
const tileOrder: Array<{
  key: PageKey
  href: string
  span: string
  featured?: boolean
}> = [
  { key: 'gallery',     href: '/gallery',      span: 'sm:col-span-2 md:col-span-4 md:row-span-2', featured: true },
  { key: 'theLand',     href: '/our-story',    span: 'sm:col-span-1 md:col-span-2 md:row-span-2', featured: true },
  { key: 'orchard',     href: '/orchard',      span: 'sm:col-span-1 md:col-span-3 md:row-span-1' },
  { key: 'water',       href: '/water',        span: 'sm:col-span-1 md:col-span-3 md:row-span-1' },
  { key: 'wildlife',    href: '/wildlife',     span: 'sm:col-span-1 md:col-span-2 md:row-span-2', featured: true },
  { key: 'ourFamily',   href: '/our-family',   span: 'sm:col-span-2 md:col-span-4 md:row-span-1' },
  { key: 'maps',        href: '/maps',         span: 'sm:col-span-1 md:col-span-2 md:row-span-1' },
  { key: 'calendar',    href: '/calendar',     span: 'sm:col-span-1 md:col-span-2 md:row-span-1' },
  { key: 'theArea',     href: '/the-area',     span: 'sm:col-span-1 md:col-span-3 md:row-span-1' },
  { key: 'vault',       href: '/vault',        span: 'sm:col-span-1 md:col-span-3 md:row-span-1' },
  { key: 'ownerReadme', href: '/owner-readme', span: 'sm:col-span-2 md:col-span-6 md:row-span-1' },
]

// 📋 Converts decimal lat/long to degrees°minutes' N/S/E/W format
function toDegreesMinutes(decimal: number, isLat: boolean): string {
  const abs = Math.abs(decimal)
  const deg = Math.floor(abs)
  const min = ((abs - deg) * 60).toFixed(1)
  const dir = isLat ? (decimal >= 0 ? 'N' : 'S') : (decimal >= 0 ? 'E' : 'W')
  return `${deg}\u00b0 ${min}' ${dir}`
}

export default function Home() {
  const { settings, loaded, saveSettings } = useSiteConfig()
  const { isOwner } = useAuth()

  const [heroUrl, setHeroUrl] = useState<string | null>(null)
  const [heroCaption, setHeroCaption] = useState('')
  const [editCaption, setEditCaption] = useState('')
  const [posX, setPosX] = useState(50)
  const [posY, setPosY] = useState(50)
  const [zoom, setZoom] = useState(100)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [previews, setPreviews] = useState<Record<string, TilePreview>>({})

  // Editable property title, by-line, coordinates & visible pages
  const [editName, setEditName] = useState(settings.propertyName)
  const [editTagline, setEditTagline] = useState(settings.tagline)
  const [editRegion, setEditRegion] = useState(settings.location.region)
  const [editLat, setEditLat] = useState(String(settings.location.lat))
  const [editLng, setEditLng] = useState(String(settings.location.lng))
  const [editShowCoords, setEditShowCoords] = useState(settings.location.showCoordinates)
  const [editPages, setEditPages] = useState<Record<PageKey, boolean>>(settings.enabledPages)
  const [syncedFromServer, setSyncedFromServer] = useState(false)

  // Sync draft form once server settings hydrate
  if (loaded && !syncedFromServer) {
    setSyncedFromServer(true)
    setEditName(settings.propertyName)
    setEditTagline(settings.tagline)
    setEditRegion(settings.location.region)
    setEditLat(String(settings.location.lat))
    setEditLng(String(settings.location.lng))
    setEditShowCoords(settings.location.showCoordinates)
    setEditPages(settings.enabledPages)
  }

  const enabledTiles = tileOrder.filter((tile) => settings.enabledPages[tile.key])

  const latStr = toDegreesMinutes(settings.location.lat, true)
  const lngStr = toDegreesMinutes(settings.location.lng, false)

  useEffect(() => {
    let active = true
    getPageContent<HomePageContent>('home').then((content) => {
      if (!active || !content) return
      if (content.heroUrl) setHeroUrl(content.heroUrl)
      if (content.heroCaption) {
        setHeroCaption(content.heroCaption)
        setEditCaption(content.heroCaption)
      }
      if (content.heroPosX !== undefined) setPosX(content.heroPosX)
      if (content.heroPosY !== undefined) setPosY(content.heroPosY)
      if (content.heroZoom !== undefined) setZoom(content.heroZoom)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/page-previews', { credentials: 'same-origin' })
      .then((res) => (res.ok ? (res.json() as Promise<{ data?: Record<string, TilePreview> }>) : null))
      .then((body) => {
        if (active && body?.data) setPreviews(body.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isOwner])

  const uploadHero = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const uploaded = await uploadPhotoFile({
      file,
      page: 'home',
      caption: editCaption || 'Hero photo',
      category: 'hero',
      is_private: false,
    })
    if (!uploaded) {
      setUploading(false)
      return
    }
    const ok = await savePageContent<HomePageContent>('home', {
      heroUrl: uploaded.url,
      heroCaption: editCaption,
      heroPosX: posX,
      heroPosY: posY,
      heroZoom: zoom,
    })
    if (ok) {
      setHeroUrl(uploaded.url)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setUploading(false)
  }

  const togglePage = (key: PageKey) => {
    setEditPages((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const saveAll = async () => {
    setSaving(true)
    const parsedLat = Number.parseFloat(editLat)
    const parsedLng = Number.parseFloat(editLng)

    const [homeOk, settingsOk] = await Promise.all([
      savePageContent<HomePageContent>('home', {
        heroUrl,
        heroCaption: editCaption,
        heroPosX: posX,
        heroPosY: posY,
        heroZoom: zoom,
      }),
      saveSettings({
        propertyName: editName.trim() || settings.propertyName,
        tagline: editTagline.trim(),
        location: {
          lat: Number.isFinite(parsedLat) ? parsedLat : settings.location.lat,
          lng: Number.isFinite(parsedLng) ? parsedLng : settings.location.lng,
          region: editRegion.trim() || settings.location.region,
          showCoordinates: editShowCoords,
        },
        enabledPages: editPages,
      }),
    ])

    if (homeOk && settingsOk) {
      setHeroCaption(editCaption)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setSaving(false)
  }

  return (
    <main className="min-h-screen bg-light">
      <Nav />
      <Banner
        propertyName={settings.propertyName}
        tagline={settings.tagline}
        imageUrl={heroUrl ?? undefined}
        imagePosition={`${posX}% ${posY}%`}
        imageZoom={zoom}
      />

      {/* Location + caption bar */}
      {(settings.location.showCoordinates || heroCaption) && (
        <div className="bg-white border-b border-light">
          <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
            {settings.location.showCoordinates ? (
              <p
                style={{ fontFamily: theme.locationFont }}
                className="text-sm font-light tracking-widest text-dark opacity-60"
              >
                {latStr} &nbsp;&middot;&nbsp; {lngStr}
              </p>
            ) : (
              <p className="text-xs tracking-wide text-dark opacity-50">
                {settings.location.region}
              </p>
            )}
            {heroCaption && (
              <p className="text-xs text-dark opacity-50 italic">{heroCaption}</p>
            )}
          </div>
        </div>
      )}

      {/* Bento Montage of Selectable Page Tiles */}
      <section className="max-w-4xl mx-auto px-6 py-10 space-y-4">
        {isOwner && (
          <div className="flex items-center justify-between text-xs text-dark/55 px-1">
            <span>
              Showing <strong>{enabledTiles.length}</strong> of {tileOrder.length} property sections
            </span>
            <span>Tap ✏️ (bottom-right) to choose pages or edit title &amp; coordinates</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 auto-rows-[165px] md:auto-rows-[175px] grid-flow-dense gap-4">
          {enabledTiles.map((tile) => {
            const page = config.pages[tile.key]
            const preview = previews[tile.key]
            return (
              <PageTile
                key={tile.key}
                title={page.title}
                description={page.description}
                emoji={page.emoji}
                href={tile.href}
                isPrivate={page.private}
                imageUrl={preview?.imageUrl}
                posX={preview?.posX}
                posY={preview?.posY}
                zoom={preview?.zoom}
                className={tile.span}
                featured={tile.featured}
              />
            )
          })}
        </div>
      </section>

      <footer className="text-center text-sm text-dark opacity-40 py-8 border-t border-light">
        <p>{settings.propertyName} · {settings.location.region}</p>
        <p className="mt-2 opacity-50 text-xs">
          <a href="/faq" className="underline">FAQ</a>
          {' · '}
          <a href="/privacy-policy" className="underline">Privacy Policy</a>
          {' · '}
          <a href="/disclaimer" className="underline">Disclaimer</a>
        </p>
        <p className="mt-1 opacity-30 text-xs">Built with Southwest Story · Dunsborough WA</p>
      </footer>

      <EditSidebar pageName="Home & Site Settings">
        <div className="space-y-6">

          {/* Property Name & By-line */}
          <div className="space-y-3 pb-4 border-b border-light">
            <h3 className="font-semibold text-dark">🏡 Property Title &amp; By-line</h3>
            <div>
              <label className="text-xs text-dark opacity-60 block mb-1">Property Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="eg. Rijidij or Sunnyside Olives"
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-60 block mb-1">By-line / Tagline</label>
              <input
                type="text"
                value={editTagline}
                onChange={(e) => setEditTagline(e.target.value)}
                placeholder="eg. Jarrah bushland, orchard & stories in Southwest WA"
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-60 block mb-1">Region (Footer)</label>
              <input
                type="text"
                value={editRegion}
                onChange={(e) => setEditRegion(e.target.value)}
                placeholder="eg. Southwest WA"
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Coordinates */}
          <div className="space-y-3 pb-4 border-b border-light">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-dark">📍 Coordinates</h3>
              <label className="flex items-center gap-1.5 text-xs text-dark/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editShowCoords}
                  onChange={(e) => setEditShowCoords(e.target.checked)}
                />
                Show on home
              </label>
            </div>
            <p className="text-[11px] text-dark opacity-50">
              Decimal degrees (paste straight from Google Maps, eg. -33.6139 and 115.3450)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-dark opacity-60 block mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={editLat}
                  onChange={(e) => setEditLat(e.target.value)}
                  className="w-full border border-light rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="text-xs text-dark opacity-60 block mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={editLng}
                  onChange={(e) => setEditLng(e.target.value)}
                  className="w-full border border-light rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </div>

          {/* Show / Hide Pages */}
          <div className="space-y-2.5 pb-4 border-b border-light">
            <h3 className="font-semibold text-dark">🗂️ Pages to Show</h3>
            <p className="text-[11px] text-dark opacity-50">
              Turn off any section your property doesn&apos;t use (updates Home tiles &amp; Menu).
            </p>
            <div className="space-y-1.5">
              {tileOrder.map((tile) => {
                const page = config.pages[tile.key]
                return (
                  <label
                    key={tile.key}
                    className="flex items-center justify-between text-xs text-dark py-1 px-2 rounded-lg hover:bg-light/60 cursor-pointer"
                  >
                    <span>
                      {page.emoji} {page.title}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(editPages[tile.key])}
                      onChange={() => togglePage(tile.key)}
                      className="accent-primary"
                    />
                  </label>
                )
              })}
            </div>
          </div>

          {/* Hero Photo */}
          <div className="space-y-3">
            <h3 className="font-semibold text-dark">🖼️ Hero Photo</h3>
            {heroUrl && (
              <div className="w-full h-32 rounded-lg border border-light overflow-hidden">
                <img
                  src={heroUrl}
                  alt="Current hero"
                  className="w-full h-full object-cover transition-transform duration-75"
                  style={{
                    objectPosition: `${posX}% ${posY}%`,
                    transformOrigin: `${posX}% ${posY}%`,
                    transform: `scale(${Math.max(100, zoom) / 100})`,
                  }}
                />
              </div>
            )}
            <label className="text-xs text-dark opacity-50 block">Upload a new photo</label>
            <input
              type="file"
              accept="image/*"
              onChange={uploadHero}
              disabled={uploading}
              className="w-full text-sm text-dark opacity-70"
            />
            {uploading && <p className="text-sm text-primary">Uploading...</p>}
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-dark">Photo Caption</h3>
            <p className="text-xs text-dark opacity-50">Shown faintly beside the coordinates</p>
            <input
              type="text"
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              placeholder="eg. Our home amongst the trees"
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-dark">Photo Position &amp; Zoom</h3>
              <button
                type="button"
                onClick={() => {
                  setPosX(50)
                  setPosY(50)
                  setZoom(100)
                }}
                className="text-[11px] text-primary underline"
              >
                Reset
              </button>
            </div>
            <p className="text-xs text-dark opacity-50">Frame which part of the banner photo shows</p>
            <div>
              <label className="text-xs text-dark opacity-60 flex justify-between mb-1">
                <span>Left — Right</span>
                <span className="font-mono">{posX}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={posX}
                onChange={(e) => setPosX(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-60 flex justify-between mb-1">
                <span>Up — Down</span>
                <span className="font-mono">{posY}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={posY}
                onChange={(e) => setPosY(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-60 flex justify-between mb-1">
                <span>Zoom</span>
                <span className="font-mono">{zoom}%</span>
              </label>
              <input
                type="range"
                min={100}
                max={200}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
          </div>

          <button
            onClick={() => void saveAll()}
            disabled={saving}
            className="w-full bg-primary text-white rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
          >
            {saving ? 'Saving...' : saved ? '✅ Saved!' : 'Save All Changes'}
          </button>

        </div>
      </EditSidebar>
    </main>
  )
}
