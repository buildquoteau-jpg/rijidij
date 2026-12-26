'use client'
import { useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/lib/auth'

interface IngestResult {
  id: string
  photo_id: string | null
  file_url: string | null
  transcript: string | null
  routedTo: string[]
  engine: string
  classification: {
    item_type: string
    domain: string
    target_page: string
    title: string
    summary: string
    is_private: boolean
  }
}

function pageToDomainHint(pathname: string): string {
  if (pathname.startsWith('/water')) return 'water'
  if (pathname.startsWith('/orchard')) return 'orchard'
  if (pathname.startsWith('/wildlife')) return 'wildlife'
  if (pathname.startsWith('/our-story') || pathname.startsWith('/our-family')) return 'family'
  if (pathname.startsWith('/maps')) return 'maps'
  return ''
}

export default function QuickVaultCapture() {
  const { isOwner } = useAuth()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [recording, setRecording] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<IngestResult | null>(null)
  const [togglingPublic, setTogglingPublic] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])

  if (!isOwner) return null

  const submitCapture = async (overrideFile?: File, overrideNote?: string) => {
    const activeFile = overrideFile ?? file
    const activeNote = (overrideNote ?? note).trim()
    if (!activeFile && !activeNote) return

    setSubmitting(true)
    setError('')
    setResult(null)

    try {
      const form = new FormData()
      if (activeNote) form.append('text', activeNote)
      if (activeFile) form.append('file', activeFile)
      const hint = pageToDomainHint(pathname)
      if (hint) form.append('hintDomain', hint)

      const res = await fetch('/api/vault/ingest', {
        method: 'POST',
        credentials: 'same-origin',
        body: form,
      })
      const body = (await res.json().catch(() => ({}))) as { data?: IngestResult; error?: string }
      if (!res.ok || !body.data) {
        setError(body.error ?? 'Could not save to Vault. Please try again.')
      } else {
        setResult(body.data)
        setNote('')
        setFile(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    } catch {
      setError('Network error while saving to Vault.')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop()
      setRecording(false)
      return
    }
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      audioChunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        const audioFile = new File([blob], `voice-${Date.now()}.webm`, {
          type: blob.type || 'audio/webm',
        })
        void submitCapture(audioFile, note)
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch {
      setError('Microphone permission is required for voice notes — or type your note below.')
    }
  }

  const makePublic = async () => {
    if (!result) return
    setTogglingPublic(true)
    const res = await fetch(`/api/vault/${result.id}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_private: false }),
    })
    if (res.ok) {
      setResult({
        ...result,
        classification: { ...result.classification, is_private: false },
      })
    }
    setTogglingPublic(false)
  }

  return (
    <>
      {/* Floating Quick Vault Capture button (sits left of Edit button) */}
      <button
        onClick={() => {
          setOpen(true)
          setResult(null)
          setError('')
        }}
        className="fixed bottom-6 right-20 h-12 px-4 bg-secondary text-white rounded-full shadow-lg flex items-center gap-2 hover:bg-secondary/90 transition z-40 text-sm font-medium"
        aria-label="Quick drop or speak to Vault"
        title="Drop a photo, quote, or voice note straight into the Vault"
      >
        <span>✨</span>
        <span className="hidden sm:inline">Vault Drop</span>
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-secondary text-white px-5 py-4 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide opacity-75">Quick Property Capture</p>
                <h2 className="font-semibold text-base">Drop a photo, quote, or voice note</h2>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-white/75 hover:text-white text-xl"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-dark opacity-60 leading-relaxed">
                Share an orchard photo, family BBQ snap, tank quote, or spoken note. It&apos;s filed
                automatically — <strong>private by default</strong> so nothing is exposed without your say.
              </p>

              {/* Voice + File action row */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={toggleRecording}
                  disabled={submitting}
                  className={`rounded-xl py-3 px-3 text-sm font-medium border transition flex items-center justify-center gap-2 ${
                    recording
                      ? 'bg-red-600 text-white border-red-600 animate-pulse'
                      : 'bg-light text-dark border-light hover:border-secondary'
                  }`}
                >
                  <span>{recording ? '⏹️' : '🎙️'}</span>
                  <span>{recording ? 'Stop & File' : 'Speak Note'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={submitting || recording}
                  className="rounded-xl py-3 px-3 text-sm font-medium bg-light text-dark border border-light hover:border-secondary transition flex items-center justify-center gap-2"
                >
                  <span>📷</span>
                  <span>{file ? 'Change File' : 'Photo / PDF'}</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,audio/*"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />

              {file && (
                <div className="flex items-center justify-between bg-light rounded-lg px-3 py-2 text-xs text-dark">
                  <span className="truncate font-medium">📎 {file.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null)
                      if (fileInputRef.current) fileInputRef.current.value = ''
                    }}
                    className="text-dark/50 hover:text-dark ml-2"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div>
                <label className="text-xs text-dark opacity-50 block mb-1">
                  Note or context (optional with a photo/PDF)
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder='eg. "Almond trees blossoming", "Family Christmas BBQ", or "Quote for 25,000L tank $4,200 from Think Water"'
                  className="w-full border border-light rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-secondary resize-none"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <button
                type="button"
                onClick={() => void submitCapture()}
                disabled={submitting || recording || (!file && !note.trim())}
                className="w-full bg-primary text-white rounded-xl py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
              >
                {submitting ? 'Filing to Vault...' : '✨ Save & Auto-File'}
              </button>

              {result && (
                <div className="rounded-xl bg-green-50 border border-green-200 p-4 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-green-900">✅ {result.classification.title}</p>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-green-200 text-green-800 whitespace-nowrap">
                      {result.classification.is_private ? '🔒 Private' : '🌐 Public'}
                    </span>
                  </div>
                  <p className="text-xs text-green-800">{result.classification.summary}</p>
                  {result.transcript && (
                    <p className="text-xs text-green-900/70 italic">
                      Heard: &ldquo;{result.transcript}&rdquo;
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {result.routedTo.map((dest) => (
                      <span
                        key={dest}
                        className="text-[11px] bg-green-100 text-green-900 px-2 py-0.5 rounded-full"
                      >
                        → {dest}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 pt-2 text-xs">
                    <Link
                      href="/vault"
                      onClick={() => setOpen(false)}
                      className="text-primary font-medium underline"
                    >
                      Open Owner Vault →
                    </Link>
                    {result.photo_id && result.classification.is_private && (
                      <button
                        type="button"
                        onClick={makePublic}
                        disabled={togglingPublic}
                        className="text-secondary font-medium underline disabled:opacity-50"
                      >
                        {togglingPublic ? 'Updating...' : 'Make photo public'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
