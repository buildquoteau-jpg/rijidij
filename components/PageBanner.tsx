'use client'
import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth'
import { getPageContent, savePageContent, uploadPhotoFile } from '@/lib/api'

interface PageBannerData {
  imageUrl?: string | null
  posX?: number
  posY?: number
  zoom?: number
}

interface PageBannerProps {
  pageKey: string
  emoji: string
  title: string
  subtitle: string
  isPrivate?: boolean
  rightSlot?: React.ReactNode
}

export default function PageBanner({
  pageKey,
  emoji,
  title,
  subtitle,
  isPrivate = false,
  rightSlot,
}: PageBannerProps) {
  const { isOwner } = useAuth()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [posX, setPosX] = useState(50)
  const [posY, setPosY] = useState(50)
  const [zoom, setZoom] = useState(100)
  const [editing, setEditing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const contentKey = `banner-${pageKey}`

  useEffect(() => {
    let active = true
    getPageContent<PageBannerData>(contentKey).then((data) => {
      if (!active || !data) return
      if (data.imageUrl) setImageUrl(data.imageUrl)
      if (typeof data.posX === 'number') setPosX(data.posX)
      if (typeof data.posY === 'number') setPosY(data.posY)
      if (typeof data.zoom === 'number') setZoom(data.zoom)
    })
    return () => {
      active = false
    }
  }, [contentKey])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const uploaded = await uploadPhotoFile({
      file,
      page: 'banner',
      caption: `${title} banner photo`,
      category: contentKey,
      is_private: isPrivate,
    })
    if (uploaded) {
      const ok = await savePageContent<PageBannerData>(contentKey, {
        imageUrl: uploaded.url,
        posX,
        posY,
        zoom,
      })
      if (ok) {
        setImageUrl(uploaded.url)
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
      }
    }
    setUploading(false)
  }

  const handleSavePosition = async () => {
    setSaving(true)
    const ok = await savePageContent<PageBannerData>(contentKey, {
      imageUrl,
      posX,
      posY,
      zoom,
    })
    if (ok) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setSaving(false)
  }

  const handleRemove = async () => {
    setSaving(true)
    const ok = await savePageContent<PageBannerData>(contentKey, {
      imageUrl: null,
      posX: 50,
      posY: 50,
      zoom: 100,
    })
    if (ok) {
      setImageUrl(null)
      setPosX(50)
      setPosY(50)
      setZoom(100)
      setEditing(false)
    }
    setSaving(false)
  }

  return (
    <div className="relative w-full bg-primary text-white overflow-hidden">
      {imageUrl && (
        <>
          <img
            src={imageUrl}
            alt={`${title} banner`}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-75"
            style={{
              objectPosition: `${posX}% ${posY}%`,
              transformOrigin: `${posX}% ${posY}%`,
              transform: `scale(${Math.max(100, zoom) / 100})`,
            }}
          />
          <div className="absolute inset-0 bg-black/45" />
        </>
      )}

      <div className={`relative z-10 px-6 ${imageUrl ? 'py-14 md:py-20' : 'py-10'}`}>
        <div className="max-w-3xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-4xl mb-3 drop-shadow">{emoji}</div>
            <h1 className="text-3xl font-bold drop-shadow">{title}</h1>
            <p className="mt-2 opacity-85 drop-shadow-sm">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            {rightSlot}
            {isOwner && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="text-xs bg-black/25 hover:bg-black/40 backdrop-blur-sm text-white px-3 py-1.5 rounded-lg border border-white/20 transition"
              >
                {editing ? '✕ Close' : imageUrl ? '🖼️ Edit Banner' : '🖼️ Add Banner Photo'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline owner banner editor with live preview */}
      {isOwner && editing && (
        <div className="relative z-20 bg-white text-dark border-b border-light px-6 py-4 shadow-md">
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-dark">🖼️ {title} Banner Photo</p>
                <p className="text-xs text-dark/55">
                  Upload a photo and drag the Left–Right, Up–Down, and Zoom sliders to frame it live above.
                </p>
              </div>
              <label className="cursor-pointer bg-primary text-white text-xs font-medium px-3.5 py-2 rounded-lg hover:bg-primary/90 transition">
                {uploading ? 'Uploading...' : imageUrl ? 'Change Photo' : '+ Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>

            {imageUrl && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-1">
                <div>
                  <label className="text-xs text-dark/60 flex justify-between mb-1">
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
                  <label className="text-xs text-dark/60 flex justify-between mb-1">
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
                  <label className="text-xs text-dark/60 flex justify-between mb-1">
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
            )}

            {imageUrl && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSavePosition()}
                  disabled={saving}
                  className="bg-primary text-white text-xs font-medium px-4 py-2 rounded-lg hover:bg-primary/90 transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : saved ? '✅ Saved!' : 'Save Position & Zoom'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPosX(50)
                    setPosY(50)
                    setZoom(100)
                  }}
                  className="text-xs text-dark/60 hover:text-dark px-2 py-1"
                >
                  Reset framing
                </button>
                <button
                  type="button"
                  onClick={() => void handleRemove()}
                  disabled={saving}
                  className="text-xs text-red-600 hover:underline px-2 py-1 ml-auto"
                >
                  Remove photo (back to green bar)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
