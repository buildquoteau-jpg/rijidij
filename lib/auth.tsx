'use client'
import { createContext, useContext, useEffect, useState } from 'react'

// 📋 TEMPLATE — Auth context
// Provides isOwner flag and owner session helpers backed by Cloudflare Worker + D1

export interface OwnerUser {
  id: string
  email: string
}

interface AuthContextType {
  user: OwnerUser | null
  isOwner: boolean
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signOut: () => Promise<void>
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isOwner: false,
  loading: true,
  signIn: async () => ({ ok: false }),
  signOut: async () => {},
  updatePassword: async () => ({ ok: false }),
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OwnerUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then((res) => (res.ok ? (res.json() as Promise<{ user?: OwnerUser | null }>) : { user: null }))
      .then((data) => {
        if (active) {
          setUser(data.user ?? null)
          setLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setUser(null)
          setLoading(false)
        }
      })

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }

    return () => {
      active = false
    }
  }, [])

  const signIn = async (
    email: string,
    password: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: body.error ?? 'Incorrect email or password' }
    }
    const data = (await res.json()) as { user?: OwnerUser }
    setUser(data.user ?? null)
    return { ok: Boolean(data.user) }
  }

  const signOut = async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    })
    setUser(null)
  }

  const updatePassword = async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/auth/password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: body.error ?? 'Error updating password. Try again.' }
    }
    return { ok: true }
  }

  return (
    <AuthContext.Provider value={{ user, isOwner: !!user, loading, signIn, signOut, updatePassword }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
