'use client'
import { useEffect, useRef, useState } from 'react'
import Nav from '@/components/Nav'
import PrivateGate from '@/components/PrivateGate'
import EditSidebar from '@/components/EditSidebar'
import config from '@/config'
import { listPhotos, uploadPhotoFile, type PhotoRecord } from '@/lib/api'
import { useAuth } from '@/lib/auth'

// 📋 TEMPLATE — Maps page (private by default)
// 👤 OWNER: Upload property and irrigation maps via the edit sidebar (stored privately in R2)

export default function MapsPage() {
  const { isOwner } = useAuth()
  const [maps, setMaps] = useState<PhotoRecord[]>([])
  const [uploading, setUploading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<'property' | 'irrigation' | 'garden' | 'other'>('property')
  const fileRef = useRef<HTMLInputElement>(null)

  const loadMaps = async () => {
    const data = await listPhotos('maps')
    setMaps(data)
  }

  useEffect(() => {
    if (!isOwner && config.pages.maps.private) return
    let active = true
    listPhotos('maps').then((data) => {
      if (active) setMaps(data)
    })
    return () => {
      active = false
    }
  }, [isOwner])

  const uploadMap = async (file: File) => {
    setUploading(true)
    const uploaded = await uploadPhotoFile({
      file,
      page: 'maps',
      caption: title || file.name,
      category,
      is_private: config.pages.maps.private,
    })
    if (uploaded) {
      await loadMaps()
      setTitle('')
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setUploading(false)
  }

  const content = (
    <main className="min-h-screen bg-light">
      <Nav />

      <div className="bg-primary text-white px-6 py-10">
        <div className="max-w-3xl mx-auto">
          <div className="text-4xl mb-3">🗺️</div>
          <h1 className="text-3xl font-bold">Maps</h1>
          <p className="mt-2 opacity-75">Property maps, irrigation and boundaries</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">
        {maps.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-light p-12 text-center">
            <p className="text-sm text-dark opacity-40">
              No maps uploaded yet — click ✏️ to upload your first property or irrigation map
            </p>
          </div>
        ) : (
          maps.map((map) => (
            <div key={map.id} className="bg-white rounded-2xl shadow-sm border border-light p-6">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-semibold text-dark">{map.caption}</h2>
                {map.category && (
                  <span className="text-xs bg-light text-secondary px-2 py-0.5 rounded-full capitalize">
                    {map.category}
                  </span>
                )}
              </div>
              <div className="rounded-xl overflow-hidden border border-light bg-light flex items-center justify-center min-h-48">
                <img
                  src={map.url}
                  alt={map.caption}
                  className="w-full object-contain"
                />
              </div>
            </div>
          ))
        )}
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

      <EditSidebar pageName="Maps">
        <div className="space-y-4">
          <h3 className="font-semibold text-dark">Upload Map</h3>
          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Map Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="eg. Irrigation layout"
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Type</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'property' | 'irrigation' | 'garden' | 'other')}
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            >
              <option value="property">Property</option>
              <option value="irrigation">Irrigation</option>
              <option value="garden">Garden</option>
              <option value="other">Other</option>
            </select>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) uploadMap(file)
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="w-full bg-primary text-white rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : saved ? '✅ Uploaded!' : '🗺️ Choose Map Image'}
          </button>
        </div>
      </EditSidebar>
    </main>
  )

  return config.pages.maps.private ? (
    <PrivateGate pageName="Maps">{content}</PrivateGate>
  ) : (
    content
  )
}
