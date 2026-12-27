'use client'
import { useState } from 'react'
import Link from 'next/link'
import Nav from '@/components/Nav'
import PrivateGate from '@/components/PrivateGate'

export default function VaultSharePage() {
  const [text, setText] = useState(() => {
    if (typeof window === 'undefined') return ''
    const params = new URLSearchParams(window.location.search)
    return [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join(' — ')
  })
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(() => {
    if (typeof window === 'undefined') return ''
    const params = new URLSearchParams(window.location.search)
    const saved = params.get('saved')
    if (saved) {
      const routed = params.get('routed') || '/vault'
      return `✅ Saved "${saved}" → ${routed}`
    }
    const err = params.get('error')
    if (err === 'login') return 'Please sign in first, then share the file again.'
    if (err) return 'Could not save the shared file. You can upload it manually below.'
    return ''
  })

  const submit = async () => {
    if (!text.trim() && !file) return
    setSaving(true)
    setMessage('')
    const form = new FormData()
    if (text.trim()) form.append('text', text.trim())
    if (file) form.append('file', file)
    const res = await fetch('/api/vault/ingest', {
      method: 'POST',
      credentials: 'same-origin',
      body: form,
    })
    const body = (await res.json().catch(() => ({}))) as {
      data?: { classification: { title: string }; routedTo: string[] }
      error?: string
    }
    if (res.ok && body.data) {
      setMessage(`✅ Saved "${body.data.classification.title}" → ${body.data.routedTo.join(', ')}`)
      setText('')
      setFile(null)
    } else {
      setMessage(body.error ?? 'Could not save item.')
    }
    setSaving(false)
  }

  return (
    <PrivateGate pageName="Share to Vault">
      <main className="min-h-screen bg-light">
        <Nav />
        <div className="max-w-lg mx-auto px-6 py-10 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-4">
            <h1 className="text-xl font-bold text-dark">✨ Share to Property Vault</h1>
            <p className="text-xs text-dark opacity-60">
              Drop a photo, quote, manual, or note. It will be classified and filed automatically
              (private by default).
            </p>
            <input
              type="file"
              accept="image/*,application/pdf,audio/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-sm text-dark"
            />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Add context (e.g. Orchard blossom, Family BBQ, Tank quote $4,200)"
              className="w-full border border-light rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <button
              onClick={submit}
              disabled={saving || (!text.trim() && !file)}
              className="w-full bg-primary text-white rounded-xl py-2.5 text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? 'Filing...' : 'Save to Vault'}
            </button>
            {message && <p className="text-sm text-primary font-medium">{message}</p>}
            <div className="pt-2">
              <Link href="/vault" className="text-xs text-secondary underline">
                Go to Owner Vault →
              </Link>
            </div>
          </div>
        </div>
      </main>
    </PrivateGate>
  )
}
