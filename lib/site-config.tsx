'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import config from '@/config'

export type PageKey = keyof typeof config.pages

export interface SiteSettings {
  propertyName: string
  tagline: string
  location: {
    lat: number
    lng: number
    region: string
    showCoordinates: boolean
  }
  enabledPages: Record<PageKey, boolean>
}

interface SiteConfigContextValue {
  settings: SiteSettings
  loaded: boolean
  saveSettings: (next: SiteSettings) => Promise<boolean>
}

function getDefaultSettings(): SiteSettings {
  const enabledPages = {} as Record<PageKey, boolean>
  for (const key of Object.keys(config.pages) as PageKey[]) {
    enabledPages[key] = Boolean(config.pages[key].enabled)
  }
  return {
    propertyName: config.propertyName,
    tagline: config.tagline,
    location: {
      lat: config.location.lat,
      lng: config.location.lng,
      region: config.location.region,
      showCoordinates: true,
    },
    enabledPages,
  }
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  settings: getDefaultSettings(),
  loaded: false,
  saveSettings: async () => false,
})

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(() => getDefaultSettings())
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/site-settings', { credentials: 'same-origin' })
      .then((res) => (res.ok ? (res.json() as Promise<{ data?: SiteSettings }>) : null))
      .then((body) => {
        if (!active) return
        if (body?.data) setSettings(body.data)
        setLoaded(true)
      })
      .catch(() => {
        if (active) setLoaded(true)
      })

    return () => {
      active = false
    }
  }, [])

  const saveSettings = async (next: SiteSettings): Promise<boolean> => {
    const res = await fetch('/api/site-settings', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    })
    if (!res.ok) return false
    const body = (await res.json().catch(() => ({}))) as { data?: SiteSettings }
    setSettings(body.data ?? next)
    return true
  }

  return (
    <SiteConfigContext.Provider value={{ settings, loaded, saveSettings }}>
      {children}
    </SiteConfigContext.Provider>
  )
}

export const useSiteConfig = () => useContext(SiteConfigContext)
