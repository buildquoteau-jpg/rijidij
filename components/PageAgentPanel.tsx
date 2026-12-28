'use client'
import { useEffect, useState } from 'react'
import { useAuth } from '@/lib/auth'

export type SpecialistDomain =
  | 'water'
  | 'orchard'
  | 'wildlife'
  | 'our-story'
  | 'vault'
  | 'building'
  | 'machinery'

interface AgentProfile {
  domain: SpecialistDomain
  name: string
  emoji: string
  tagline: string
  suggestions: string[]
}

interface SavedBundle {
  savedMemories?: Array<{ id: string; fact: string; category: string }>
  savedContacts?: Array<{ id: string; name: string; business?: string | null; phone?: string | null }>
  savedEquipment?: Array<{ id: string; name: string; brand_model?: string | null }>
}

interface AgentMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  saved?: SavedBundle | null
}

interface MemoryItem {
  id: string
  domain: string
  category: string
  fact: string
}

interface ContactItem {
  id: string
  name: string
  business?: string | null
  role?: string | null
  phone?: string | null
}

interface EquipmentItem {
  id: string
  name: string
  brand_model?: string | null
  purchased_from?: string | null
}

interface AgentSnapshot {
  profile: AgentProfile
  messages: AgentMessage[]
  memories: MemoryItem[]
  contacts: ContactItem[]
  equipment: EquipmentItem[]
}

interface PageAgentPanelProps {
  domain: SpecialistDomain
  defaultOpen?: boolean
  onDataLearned?: () => void
}

export default function PageAgentPanel({
  domain,
  defaultOpen = false,
  onDataLearned,
}: PageAgentPanelProps) {
  const { isOwner } = useAuth()
  const [open, setOpen] = useState(defaultOpen)
  const [tab, setTab] = useState<'chat' | 'memory'>('chat')
  const [snapshot, setSnapshot] = useState<AgentSnapshot | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [newFact, setNewFact] = useState('')
  const [savingFact, setSavingFact] = useState(false)

  const refresh = async () => {
    const res = await fetch(`/api/agents/${domain}/chat`, { credentials: 'same-origin' })
    if (res.ok) {
      const data = (await res.json()) as AgentSnapshot
      setSnapshot(data)
    }
  }

  useEffect(() => {
    if (!isOwner) return
    let active = true
    fetch(`/api/agents/${domain}/chat`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? (res.json() as Promise<AgentSnapshot>) : null))
      .then((data) => {
        if (active && data) setSnapshot(data)
      })
    return () => {
      active = false
    }
  }, [domain, isOwner])

  if (!isOwner) return null

  const sendMessage = async (textOverride?: string) => {
    const msg = (textOverride ?? input).trim()
    if (!msg || sending) return
    setSending(true)
    setInput('')

    const res = await fetch(`/api/agents/${domain}/chat`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg }),
    })

    if (res.ok) {
      await refresh()
      onDataLearned?.()
    }
    setSending(false)
  }

  const forgetMemory = async (id: string) => {
    await fetch(`/api/memories/${id}`, { method: 'DELETE', credentials: 'same-origin' })
    await refresh()
    onDataLearned?.()
  }

  const teachFact = async () => {
    const fact = newFact.trim()
    if (!fact) return
    setSavingFact(true)
    const storageDomain = domain === 'our-story' ? 'family' : domain
    const res = await fetch('/api/memories', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain: storageDomain, category: 'fact', fact }),
    })
    if (res.ok) {
      setNewFact('')
      await refresh()
      onDataLearned?.()
    }
    setSavingFact(false)
  }

  const clearHistory = async () => {
    await fetch(`/api/agents/${domain}/chat`, { method: 'DELETE', credentials: 'same-origin' })
    await refresh()
  }

  const profile = snapshot?.profile
  const memoryCount =
    (snapshot?.memories.length ?? 0) +
    (snapshot?.contacts.length ?? 0) +
    (snapshot?.equipment.length ?? 0)

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-primary/20 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-6 py-4 flex items-center justify-between gap-4 bg-primary/5 hover:bg-primary/10 transition text-left"
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">{profile?.emoji ?? '🤖'}</span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-primary">
                {profile?.name ?? 'Page Specialist Agent'}
              </h2>
              <span className="text-[11px] bg-white border border-primary/20 text-primary px-2 py-0.5 rounded-full">
                🧠 {memoryCount} learned
              </span>
            </div>
            <p className="text-xs text-dark opacity-60 mt-0.5">
              {profile?.tagline ?? 'Private owner assistant that learns about your property over time'}
            </p>
          </div>
        </div>
        <span className="text-sm font-medium text-primary whitespace-nowrap">
          {open ? 'Hide ▲' : 'Ask / Teach ▼'}
        </span>
      </button>

      {open && (
        <div className="border-t border-light">
          {/* Tabs */}
          <div className="flex items-center justify-between px-6 pt-3 border-b border-light">
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`pb-2.5 text-sm font-medium border-b-2 transition ${
                  tab === 'chat'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-dark opacity-50 hover:opacity-80'
                }`}
              >
                💬 Ask &amp; Teach
              </button>
              <button
                type="button"
                onClick={() => setTab('memory')}
                className={`pb-2.5 text-sm font-medium border-b-2 transition ${
                  tab === 'memory'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-dark opacity-50 hover:opacity-80'
                }`}
              >
                🧠 What I Remember ({memoryCount})
              </button>
            </div>
            {tab === 'chat' && (snapshot?.messages.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="text-xs text-dark opacity-40 hover:opacity-75 pb-2"
                title="Clears chat thread only — keeps all learned memories"
              >
                Clear chat
              </button>
            )}
          </div>

          {tab === 'chat' ? (
            <div className="p-5 space-y-4">
              {/* Suggestions when empty */}
              {(!snapshot || snapshot.messages.length === 0) && profile?.suggestions && (
                <div className="space-y-2">
                  <p className="text-xs text-dark opacity-50">Try asking or teaching me:</p>
                  <div className="flex flex-wrap gap-2">
                    {profile.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendMessage(s)}
                        className="text-xs bg-light hover:bg-primary/10 text-dark border border-light rounded-full px-3 py-1.5 transition text-left"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message thread */}
              {snapshot && snapshot.messages.length > 0 && (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {snapshot.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3.5 text-sm ${
                        m.role === 'user'
                          ? 'bg-primary text-white ml-8'
                          : 'bg-light text-dark mr-6'
                      }`}
                    >
                      <p className="whitespace-pre-line leading-relaxed">{m.content}</p>
                      {m.role === 'assistant' && m.saved && (
                        <div className="mt-2.5 pt-2 border-t border-black/10 space-y-1">
                          {m.saved.savedMemories?.map((mem) => (
                            <div
                              key={mem.id}
                              className="flex items-center justify-between gap-2 text-xs bg-white/80 rounded-lg px-2.5 py-1 text-primary"
                            >
                              <span>🧠 Remembered: {mem.fact}</span>
                              <button
                                type="button"
                                onClick={() => void forgetMemory(mem.id)}
                                className="underline opacity-60 hover:opacity-100 whitespace-nowrap"
                              >
                                Undo
                              </button>
                            </div>
                          ))}
                          {m.saved.savedContacts?.map((c) => (
                            <div
                              key={c.id}
                              className="text-xs bg-white/80 rounded-lg px-2.5 py-1 text-secondary"
                            >
                              📞 Saved contact: {c.name}
                              {c.business ? ` (${c.business})` : ''}
                              {c.phone ? ` — ${c.phone}` : ''}
                            </div>
                          ))}
                          {m.saved.savedEquipment?.map((eq) => (
                            <div
                              key={eq.id}
                              className="text-xs bg-white/80 rounded-lg px-2.5 py-1 text-secondary"
                            >
                              ⚙️ Saved equipment: {eq.name}
                              {eq.brand_model ? ` (${eq.brand_model})` : ''}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Chat input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void sendMessage()}
                  placeholder="Ask a question or teach a new fact (e.g. 'Remember Mick fixed the bore pump, 04xx...')"
                  className="flex-1 border border-light rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => void sendMessage()}
                  disabled={sending || !input.trim()}
                  className="bg-primary text-white rounded-xl px-4 py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
                >
                  {sending ? '...' : 'Send'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5 space-y-5 text-sm">
              {/* Teach directly */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFact}
                  onChange={(e) => setNewFact(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void teachFact()}
                  placeholder="Teach a durable fact directly..."
                  className="flex-1 border border-light rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => void teachFact()}
                  disabled={savingFact || !newFact.trim()}
                  className="bg-secondary text-white rounded-xl px-4 py-2 text-xs font-medium disabled:opacity-50"
                >
                  {savingFact ? 'Saving...' : '+ Remember'}
                </button>
              </div>

              {/* Equipment list */}
              {snapshot && snapshot.equipment.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-dark opacity-50 mb-2">
                    ⚙️ Equipment on File
                  </p>
                  <div className="space-y-1.5">
                    {snapshot.equipment.map((eq) => (
                      <div key={eq.id} className="bg-light rounded-lg px-3 py-2 text-xs">
                        <span className="font-semibold text-dark">{eq.name}</span>
                        {eq.brand_model && <span className="text-dark/70"> · {eq.brand_model}</span>}
                        {eq.purchased_from && (
                          <span className="text-secondary"> · Bought from {eq.purchased_from}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Contacts list */}
              {snapshot && snapshot.contacts.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-dark opacity-50 mb-2">
                    📞 Saved Contacts
                  </p>
                  <div className="space-y-1.5">
                    {snapshot.contacts.map((c) => (
                      <div key={c.id} className="bg-light rounded-lg px-3 py-2 text-xs flex justify-between gap-2">
                        <div>
                          <span className="font-semibold text-dark">{c.name}</span>
                          {c.business && <span className="text-dark/60"> · {c.business}</span>}
                          {c.role && <span className="text-secondary"> ({c.role})</span>}
                        </div>
                        {c.phone && (
                          <a href={`tel:${c.phone}`} className="text-primary font-medium underline whitespace-nowrap">
                            {c.phone}
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Learned memories */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-dark opacity-50 mb-2">
                  🧠 Learned Property Facts
                </p>
                {!snapshot || snapshot.memories.length === 0 ? (
                  <p className="text-xs text-dark opacity-40">
                    No facts saved yet — chat with the specialist or drop quotes/notes into the Vault to teach it!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {snapshot.memories.map((mem) => (
                      <div
                        key={mem.id}
                        className="bg-light rounded-lg px-3 py-2 text-xs flex items-start justify-between gap-3"
                      >
                        <p className="text-dark">{mem.fact}</p>
                        <button
                          type="button"
                          onClick={() => void forgetMemory(mem.id)}
                          className="text-dark/40 hover:text-red-600 whitespace-nowrap"
                          title="Forget this memory"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
