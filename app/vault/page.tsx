'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Nav from '@/components/Nav'
import PrivateGate from '@/components/PrivateGate'
import PageAgentPanel from '@/components/PageAgentPanel'
import Loading from '@/components/Loading'
import config from '@/config'
import { useAuth } from '@/lib/auth'

interface VaultItem {
  id: string
  file_url: string | null
  mime_type: string | null
  file_name: string | null
  item_type: string
  domain: string
  target_page: string
  title: string
  summary: string | null
  extracted: { vendor?: string; amount?: string } | null
  photo_id: string | null
  is_private: boolean
  created_at: string
}

interface EquipmentRecord {
  id: string
  domain: string
  name: string
  brand_model?: string | null
  purchased_from?: string | null
  purchase_date?: string | null
  warranty_until?: string | null
  notes?: string | null
}

interface ContactRecord {
  id: string
  domain: string
  name: string
  business?: string | null
  role?: string | null
  phone?: string | null
  email?: string | null
  notes?: string | null
}

interface MemoryRecord {
  id: string
  domain: string
  category: string
  fact: string
  created_at: string
}

interface VaultTokenRecord {
  id: string
  label: string
  created_at: string
  last_used_at: string | null
}

const ITEM_EMOJI: Record<string, string> = {
  quote: '🧾',
  invoice: '💳',
  manual: '📘',
  photo: '📷',
  voice_note: '🎙️',
  document: '📄',
  note: '📝',
}

export default function OwnerVaultPage() {
  const { isOwner } = useAuth()
  const [tab, setTab] = useState<'vault' | 'equipment' | 'contacts' | 'memory' | 'share' | 'backup'>('vault')
  const [vaultAgent, setVaultAgent] = useState<'vault' | 'building' | 'machinery'>('vault')
  const [items, setItems] = useState<VaultItem[]>([])
  const [equipment, setEquipment] = useState<EquipmentRecord[]>([])
  const [contacts, setContacts] = useState<ContactRecord[]>([])
  const [memories, setMemories] = useState<MemoryRecord[]>([])
  const [tokens, setTokens] = useState<VaultTokenRecord[]>([])
  const [tokenLabel, setTokenLabel] = useState('My iPhone Share Sheet')
  const [freshToken, setFreshToken] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [siteOrigin] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://your-property-site.com',
  )
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [newEquipment, setNewEquipment] = useState({
    domain: 'water',
    name: '',
    brand_model: '',
    purchased_from: '',
    purchase_date: '',
    warranty_until: '',
    notes: '',
  })
  const [newContact, setNewContact] = useState({
    domain: 'water',
    name: '',
    business: '',
    role: '',
    phone: '',
    email: '',
    notes: '',
  })
  const [newMemory, setNewMemory] = useState({ domain: 'water', fact: '' })

  const loadAll = async (q = search, type = typeFilter) => {
    const qs = new URLSearchParams()
    if (type !== 'all') qs.set('type', type)
    if (q.trim()) qs.set('q', q.trim())

    const [vRes, eRes, cRes, mRes, tRes] = await Promise.all([
      fetch(`/api/vault?${qs.toString()}`, { credentials: 'same-origin' }),
      fetch('/api/equipment', { credentials: 'same-origin' }),
      fetch('/api/contacts', { credentials: 'same-origin' }),
      fetch('/api/memories', { credentials: 'same-origin' }),
      fetch('/api/vault/tokens', { credentials: 'same-origin' }),
    ])

    if (vRes.ok) setItems(((await vRes.json()) as { data?: VaultItem[] }).data ?? [])
    if (eRes.ok) setEquipment(((await eRes.json()) as { data?: EquipmentRecord[] }).data ?? [])
    if (cRes.ok) setContacts(((await cRes.json()) as { data?: ContactRecord[] }).data ?? [])
    if (mRes.ok) setMemories(((await mRes.json()) as { data?: MemoryRecord[] }).data ?? [])
    if (tRes.ok) setTokens(((await tRes.json()) as { data?: VaultTokenRecord[] }).data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    if (!isOwner) return
    let active = true
    const qs = new URLSearchParams()
    if (typeFilter !== 'all') qs.set('type', typeFilter)
    if (search.trim()) qs.set('q', search.trim())

    Promise.all([
      fetch(`/api/vault?${qs.toString()}`, { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ data?: VaultItem[] }>) : { data: [] },
      ),
      fetch('/api/equipment', { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ data?: EquipmentRecord[] }>) : { data: [] },
      ),
      fetch('/api/contacts', { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ data?: ContactRecord[] }>) : { data: [] },
      ),
      fetch('/api/memories', { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ data?: MemoryRecord[] }>) : { data: [] },
      ),
      fetch('/api/vault/tokens', { credentials: 'same-origin' }).then((r) =>
        r.ok ? (r.json() as Promise<{ data?: VaultTokenRecord[] }>) : { data: [] },
      ),
    ]).then(([v, e, c, m, t]) => {
      if (!active) return
      setItems(v.data ?? [])
      setEquipment(e.data ?? [])
      setContacts(c.data ?? [])
      setMemories(m.data ?? [])
      setTokens(t.data ?? [])
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [isOwner, typeFilter, search])

  const createShareToken = async () => {
    const res = await fetch('/api/vault/tokens', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: tokenLabel.trim() || 'iPhone Share Sheet' }),
    })
    if (res.ok) {
      const json = (await res.json()) as { data?: { token?: string } }
      if (json.data?.token) {
        setFreshToken(json.data.token)
      }
      await loadAll()
    }
  }

  const revokeShareToken = async (id: string) => {
    await fetch(`/api/vault/tokens/${id}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    })
    await loadAll()
  }

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      // Clipboard may be unavailable on non-HTTPS previews
    }
  }

  const updateVaultItem = async (
    id: string,
    patch: { target_page?: string; is_private?: boolean },
  ) => {
    await fetch(`/api/vault/${id}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    await loadAll()
  }

  const deleteVaultItem = async (id: string) => {
    await fetch(`/api/vault/${id}`, { method: 'DELETE', credentials: 'same-origin' })
    await loadAll()
  }

  const addEquipment = async () => {
    if (!newEquipment.name.trim()) return
    const res = await fetch('/api/equipment', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newEquipment),
    })
    if (res.ok) {
      setNewEquipment({
        domain: 'water',
        name: '',
        brand_model: '',
        purchased_from: '',
        purchase_date: '',
        warranty_until: '',
        notes: '',
      })
      await loadAll()
    }
  }

  const addContact = async () => {
    if (!newContact.name.trim()) return
    const res = await fetch('/api/contacts', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newContact),
    })
    if (res.ok) {
      setNewContact({
        domain: 'water',
        name: '',
        business: '',
        role: '',
        phone: '',
        email: '',
        notes: '',
      })
      await loadAll()
    }
  }

  const addMemory = async () => {
    if (!newMemory.fact.trim()) return
    const res = await fetch('/api/memories', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newMemory),
    })
    if (res.ok) {
      setNewMemory({ domain: 'water', fact: '' })
      await loadAll()
    }
  }

  return (
    <PrivateGate pageName="Owner Vault">
      <main className="min-h-screen bg-light">
        <Nav />

        <div className="bg-primary text-white px-6 py-10">
          <div className="max-w-3xl mx-auto flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="text-4xl mb-3">🗄️</div>
              <h1 className="text-3xl font-bold">Owner Vault</h1>
              <p className="mt-2 opacity-75">
                Private storage for quotes, invoices, manuals, equipment, tradies &amp; learned farm memory
              </p>
            </div>
            <Link
              href="/owner-readme"
              className="text-xs bg-white/15 hover:bg-white/25 px-3 py-2 rounded-lg transition"
            >
              🔑 Account Handover Notes →
            </Link>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-6 py-8 space-y-8">
          {/* Aussie Property Crew Switcher (Ledger / Chippy / Diesel) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-dark/50 mr-1">Ask your crew:</span>
              {(
                [
                  { id: 'vault', label: `🗄️ ${config.agents?.vault ?? 'Ledger'} · Bills & Vault` },
                  { id: 'building', label: `🔨 ${config.agents?.building ?? 'Chippy'} · Building` },
                  { id: 'machinery', label: `🚜 ${config.agents?.machinery ?? 'Diesel'} · Machinery` },
                ] as const
              ).map((crew) => (
                <button
                  key={crew.id}
                  type="button"
                  onClick={() => setVaultAgent(crew.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                    vaultAgent === crew.id
                      ? 'bg-primary text-white shadow-sm'
                      : 'bg-white text-dark/70 border border-light hover:border-primary/40'
                  }`}
                >
                  {crew.label}
                </button>
              ))}
            </div>
            <PageAgentPanel domain={vaultAgent} onDataLearned={() => void loadAll()} />
          </div>

          {/* Section Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'vault', label: `🗄️ Vault & Quotes (${items.length})` },
              { id: 'equipment', label: `⚙️ Equipment (${equipment.length})` },
              { id: 'contacts', label: `📞 Tradies (${contacts.length})` },
              { id: 'memory', label: `🧠 Agent Memory (${memories.length})` },
              { id: 'share', label: `📱 Phone & Email Share` },
              { id: 'backup', label: `💾 Backup & Export` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                  tab === t.id
                    ? 'bg-primary text-white shadow-sm'
                    : 'bg-white text-dark opacity-70 hover:opacity-100 border border-light'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loading ? (
            <Loading message="Opening your property vault..." />
          ) : tab === 'vault' ? (
            <div className="space-y-4">
              {/* Search + filter */}
              <div className="bg-white rounded-2xl border border-light p-4 flex flex-col sm:flex-row gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search quotes, invoices, manuals, photos, notes..."
                  className="flex-1 border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                >
                  <option value="all">All types</option>
                  <option value="quote">🧾 Quotes</option>
                  <option value="invoice">💳 Invoices</option>
                  <option value="manual">📘 Manuals</option>
                  <option value="photo">📷 Photos</option>
                  <option value="voice_note">🎙️ Voice Notes</option>
                  <option value="document">📄 Documents</option>
                </select>
              </div>

              {items.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-light p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-dark opacity-60">Your Vault is ready</p>
                  <p className="text-xs text-dark opacity-40">
                    Tap the ✨ Vault Drop button in the bottom-right corner to speak a note or drop a
                    quote, pump manual, orchard photo, or family BBQ snap.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const addedDate = item.created_at
                      ? new Date(item.created_at.replace(' ', 'T') + (item.created_at.includes('Z') ? '' : 'Z')).toLocaleDateString('en-AU', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : ''
                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl shadow-sm border border-light p-4 flex gap-3.5 items-start overflow-hidden"
                      >
                        {item.file_url && item.mime_type?.startsWith('image/') ? (
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-light flex-shrink-0 border border-light"
                          >
                            <img
                              src={item.file_url}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          </a>
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-light flex items-center justify-center text-xl flex-shrink-0">
                            {ITEM_EMOJI[item.item_type] || '📄'}
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-dark text-sm leading-snug break-words min-w-0">
                              {item.title}
                            </h3>
                            <span className="text-[11px] bg-light text-secondary px-2 py-0.5 rounded-full whitespace-nowrap capitalize flex-shrink-0">
                              {item.item_type.replace('_', ' ')} · {item.domain}
                            </span>
                          </div>

                          {(item.file_name || addedDate) && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-dark/50">
                              {item.file_name && (
                                <span className="truncate max-w-full" title={item.file_name}>
                                  📎 {item.file_name}
                                </span>
                              )}
                              {addedDate && <span className="whitespace-nowrap">· {addedDate}</span>}
                            </div>
                          )}

                          {item.summary && (
                            <p className="text-xs text-dark/70 leading-relaxed break-words line-clamp-3">
                              {item.summary}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-light/70 text-xs">
                            {item.extracted?.amount && (
                              <span className="bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5 rounded-full font-medium">
                                {item.extracted.amount}
                              </span>
                            )}
                            {item.file_url && (
                              <>
                                <a
                                  href={item.file_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-medium hover:bg-primary/15 transition"
                                >
                                  Open
                                </a>
                                <a
                                  href={`${item.file_url}&download=1`}
                                  download={item.file_name || undefined}
                                  className="px-2.5 py-1 rounded-lg bg-light text-dark/80 font-medium hover:bg-light/80 transition"
                                >
                                  Download
                                </a>
                              </>
                            )}
                            <select
                              value={item.target_page}
                              onChange={(e) =>
                                void updateVaultItem(item.id, { target_page: e.target.value })
                              }
                              aria-label="Move item to page"
                              className="border border-light rounded-lg px-2 py-1 text-xs bg-light/50"
                            >
                              <option value="vault">📁 Vault</option>
                              <option value="orchard">🍊 Orchard</option>
                              <option value="gallery">📷 Gallery</option>
                              <option value="our-story">🌿 Timeline</option>
                              <option value="water">💧 Water</option>
                              <option value="wildlife">🦜 Wildlife</option>
                              <option value="maps">🗺️ Maps</option>
                              <option value="calendar">📅 Calendar</option>
                            </select>
                            {item.mime_type?.startsWith('image/') && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateVaultItem(item.id, { is_private: !item.is_private })
                                }
                                className="px-2 py-1 rounded-lg border border-light text-dark/70 hover:text-dark"
                              >
                                {item.is_private ? '🔒 Private' : '🌐 Public'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void deleteVaultItem(item.id)}
                              className="text-dark/40 hover:text-red-600 ml-auto px-1 py-1"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : tab === 'equipment' ? (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-3">
                <h2 className="font-semibold text-dark">Add Property Equipment</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newEquipment.name}
                    onChange={(e) => setNewEquipment({ ...newEquipment, name: e.target.value })}
                    placeholder="Item (eg. Bore Submersible Pump)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={newEquipment.brand_model}
                    onChange={(e) =>
                      setNewEquipment({ ...newEquipment, brand_model: e.target.value })
                    }
                    placeholder="Brand & Model (eg. Davey HS50-06)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={newEquipment.purchased_from}
                    onChange={(e) =>
                      setNewEquipment({ ...newEquipment, purchased_from: e.target.value })
                    }
                    placeholder="Bought from (eg. Think Water Busselton)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <select
                    value={newEquipment.domain}
                    onChange={(e) => setNewEquipment({ ...newEquipment, domain: e.target.value })}
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="water">💧 Water / Bore / Retic</option>
                    <option value="orchard">🍊 Orchard / Garden</option>
                    <option value="general">🏡 General Property</option>
                  </select>
                </div>
                <textarea
                  value={newEquipment.notes}
                  onChange={(e) => setNewEquipment({ ...newEquipment, notes: e.target.value })}
                  rows={2}
                  placeholder="Serial number, filter size, pressure setting, warranty notes..."
                  className="w-full border border-light rounded-lg px-3 py-2 text-sm resize-none"
                />
                <button
                  type="button"
                  onClick={() => void addEquipment()}
                  disabled={!newEquipment.name.trim()}
                  className="bg-primary text-white rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50"
                >
                  + Save Equipment
                </button>
              </div>

              <div className="space-y-3">
                {equipment.map((eq) => (
                  <div
                    key={eq.id}
                    className="bg-white rounded-2xl border border-light p-5 flex justify-between gap-4"
                  >
                    <div>
                      <p className="font-semibold text-dark">{eq.name}</p>
                      {eq.brand_model && <p className="text-sm text-primary">{eq.brand_model}</p>}
                      {eq.purchased_from && (
                        <p className="text-xs text-dark opacity-60 mt-1">
                          Supplier: {eq.purchased_from}
                        </p>
                      )}
                      {eq.notes && <p className="text-xs text-dark opacity-60 mt-1">{eq.notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/equipment/${eq.id}`, {
                          method: 'DELETE',
                          credentials: 'same-origin',
                        })
                        await loadAll()
                      }}
                      className="text-xs text-dark/40 hover:text-red-600 self-start"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'contacts' ? (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-3">
                <h2 className="font-semibold text-dark">Add Trusted Tradie or Local Contact</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newContact.name}
                    onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                    placeholder="Name (eg. Mick)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={newContact.business}
                    onChange={(e) => setNewContact({ ...newContact, business: e.target.value })}
                    placeholder="Business (eg. South West Bore & Pump)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={newContact.role}
                    onChange={(e) => setNewContact({ ...newContact, role: e.target.value })}
                    placeholder="Specialty (eg. Bore mechanic, Reticulation)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    value={newContact.phone}
                    onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                    placeholder="Phone (eg. 0412 345 678)"
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <select
                    value={newContact.domain}
                    onChange={(e) => setNewContact({ ...newContact, domain: e.target.value })}
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="water">💧 Water / Bore / Retic</option>
                    <option value="orchard">🍊 Orchard / Trees</option>
                    <option value="wildlife">🦜 Wildlife / Bushland</option>
                    <option value="general">🏡 General Property</option>
                  </select>
                </div>
                <textarea
                  value={newContact.notes}
                  onChange={(e) => setNewContact({ ...newContact, notes: e.target.value })}
                  rows={2}
                  placeholder="Notes (eg. Installed our submersible pump, knows where the solenoid box is)"
                  className="w-full border border-light rounded-lg px-3 py-2 text-sm resize-none"
                />
                <button
                  type="button"
                  onClick={() => void addContact()}
                  disabled={!newContact.name.trim()}
                  className="bg-primary text-white rounded-lg px-5 py-2 text-sm font-medium disabled:opacity-50"
                >
                  + Save Contact
                </button>
              </div>

              <div className="space-y-3">
                {contacts.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-light p-5 flex justify-between gap-4"
                  >
                    <div>
                      <p className="font-semibold text-dark">
                        {c.name}
                        {c.business ? ` — ${c.business}` : ''}
                      </p>
                      {c.role && <p className="text-xs text-secondary">{c.role}</p>}
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="text-sm text-primary underline block mt-1">
                          📞 {c.phone}
                        </a>
                      )}
                      {c.notes && <p className="text-xs text-dark opacity-60 mt-1">{c.notes}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/contacts/${c.id}`, {
                          method: 'DELETE',
                          credentials: 'same-origin',
                        })
                        await loadAll()
                      }}
                      className="text-xs text-dark/40 hover:text-red-600 self-start"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'memory' ? (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-3">
                <h2 className="font-semibold text-dark">Teach Your Farm Specialists a Fact</h2>
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={newMemory.domain}
                    onChange={(e) => setNewMemory({ ...newMemory, domain: e.target.value })}
                    className="border border-light rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="water">💧 Water &amp; Retic</option>
                    <option value="orchard">🍊 Orchard</option>
                    <option value="wildlife">🦜 Wildlife</option>
                    <option value="family">🌿 Story &amp; Family</option>
                    <option value="general">🏡 General</option>
                  </select>
                  <input
                    type="text"
                    value={newMemory.fact}
                    onChange={(e) => setNewMemory({ ...newMemory, fact: e.target.value })}
                    placeholder="eg. Solenoid valve box #2 is buried 1m north of the lemon tree"
                    className="flex-1 border border-light rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void addMemory()}
                    disabled={!newMemory.fact.trim()}
                    className="bg-primary text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
                  >
                    + Teach
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {memories.map((m) => (
                  <div
                    key={m.id}
                    className="bg-white rounded-xl border border-light px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div>
                      <span className="text-[11px] bg-light text-secondary px-2 py-0.5 rounded-full uppercase mr-2">
                        {m.domain}
                      </span>
                      <span className="text-sm text-dark">{m.fact}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/memories/${m.id}`, {
                          method: 'DELETE',
                          credentials: 'same-origin',
                        })
                        await loadAll()
                      }}
                      className="text-xs text-dark/40 hover:text-red-600"
                    >
                      Forget
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'share' ? (
            <div className="space-y-6">
              {/* Android: Native PWA Share Sheet (Zero setup!) */}
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="font-semibold text-dark">🤖 Android Phones — Native Share Menu (Easiest)</h2>
                  <span className="text-[11px] bg-green-50 text-green-800 border border-green-200 px-2.5 py-0.5 rounded-full font-medium">
                    No Shortcuts app needed
                  </span>
                </div>
                <p className="text-xs text-dark opacity-70">
                  Android Chrome natively lets this website appear in your phone&apos;s Share menu for PDFs,
                  emails, photos, and audio.
                </p>
                <ol className="text-xs text-dark opacity-80 space-y-1.5 list-decimal list-inside">
                  <li>
                    Open <span className="font-mono">{siteOrigin}</span> in <strong>Chrome</strong> and make
                    sure you are signed in.
                  </li>
                  <li>
                    Tap the <strong>⋮</strong> menu in the top-right → tap <strong>Install app</strong> (or{' '}
                    <strong>Add to Home screen</strong>).
                  </li>
                  <li>
                    Open any PDF in Gmail (like a Certificate of Title) or photo in Google Photos → tap{' '}
                    <strong>Share</strong> → pick <strong>Property Vault</strong>. Done!
                  </li>
                </ol>
                <p className="text-[11px] text-dark opacity-50">
                  Prefer a dedicated Android shortcut app? Free open-source{' '}
                  <strong>HTTP Shortcuts</strong> (or Tasker) also works with the Personal Share Token below.
                </p>
              </div>

              {/* iPhone / iPad: Apple Shortcut + Personal Share Token */}
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-4">
                <div>
                  <h2 className="font-semibold text-dark">
                    📱 iPhone &amp; iPad — Share Sheet Shortcut (Gmail, Photos, Files)
                  </h2>
                  <p className="text-xs text-dark opacity-65 mt-1">
                    Apple doesn&apos;t let websites join the iOS Share menu automatically, so a tiny 3-step Apple
                    Shortcut gives you a 1-tap <strong>Send to {config.propertyName} Vault</strong> button inside
                    Gmail, Photos, WhatsApp, and Files — without saving files to your phone first.
                  </p>
                </div>

                {/* Generate token */}
                <div className="bg-light/60 rounded-xl p-4 space-y-3 border border-light">
                  <p className="text-xs font-semibold text-dark">Step 1: Generate a Personal Share Token</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={tokenLabel}
                      onChange={(e) => setTokenLabel(e.target.value)}
                      placeholder="Label (e.g. My iPhone)"
                      className="flex-1 bg-white border border-light rounded-lg px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => void createShareToken()}
                      className="bg-primary text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-primary/90"
                    >
                      + Create Share Token
                    </button>
                  </div>

                  {freshToken && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                      <p className="text-xs font-semibold text-amber-900">
                        🔑 Copy this token now — it is only shown once:
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-xs bg-white border border-amber-200 rounded px-2.5 py-1.5 break-all">
                          Bearer {freshToken}
                        </code>
                        <button
                          type="button"
                          onClick={() => void copyText('bearer', `Bearer ${freshToken}`)}
                          className="bg-primary text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap"
                        >
                          {copiedKey === 'bearer' ? '✓ Copied' : 'Copy Header'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3-step Shortcut instructions */}
                <div className="space-y-2 text-xs text-dark opacity-80">
                  <p className="font-semibold text-dark opacity-100">
                    Step 2: Create the 1-action Shortcut in Apple&apos;s Shortcuts app (takes 60 seconds)
                  </p>
                  <ol className="space-y-2 list-decimal list-inside">
                    <li>
                      Open Apple&apos;s built-in <strong>Shortcuts</strong> app → tap <strong>+</strong> → name it{' '}
                      <strong>Send to {config.propertyName} Vault</strong>.
                    </li>
                    <li>
                      Tap the <strong>(i)</strong> button at the bottom → turn ON{' '}
                      <strong>Show in Share Sheet</strong> (leave it accepting Any / Files &amp; Images).
                    </li>
                    <li>
                      Add 1 action: <strong>Get Contents of URL</strong> and set:
                      <div className="mt-1.5 bg-light/70 border border-light rounded-lg p-3 space-y-1.5 font-mono text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span>URL: {siteOrigin}/api/vault/ingest</span>
                          <button
                            type="button"
                            onClick={() => void copyText('url', `${siteOrigin}/api/vault/ingest`)}
                            className="text-primary underline font-sans"
                          >
                            {copiedKey === 'url' ? 'Copied' : 'Copy URL'}
                          </button>
                        </div>
                        <div>Method: POST</div>
                        <div>Headers → Authorization: Bearer &lt;paste your token&gt;</div>
                        <div>Request Body: Form → Field &quot;file&quot; (File) = Shortcut Input</div>
                      </div>
                    </li>
                    <li>
                      (Optional) Add <strong>Show Notification</strong> → &quot;Saved to Vault!&quot;. Now tap{' '}
                      <strong>Share</strong> on any PDF in Gmail or photo in Photos →{' '}
                      <strong>Send to {config.propertyName} Vault</strong>!
                    </li>
                  </ol>
                </div>

                {/* Active tokens list */}
                <div className="pt-2 border-t border-light space-y-2">
                  <p className="text-xs font-semibold text-dark opacity-70">
                    Active Share Tokens ({tokens.length})
                  </p>
                  {tokens.length === 0 ? (
                    <p className="text-xs text-dark opacity-45">
                      No active share tokens yet. Create one above to connect your phone.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {tokens.map((tk) => (
                        <div
                          key={tk.id}
                          className="bg-light/50 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-medium text-dark">{tk.label}</p>
                            <p className="text-[11px] text-dark opacity-50">
                              Created {tk.created_at}
                              {tk.last_used_at ? ` · Last used ${tk.last_used_at}` : ' · Not used yet'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void revokeShareToken(tk.id)}
                            className="text-red-600 hover:underline text-xs"
                          >
                            Revoke
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Email-to-Vault info */}
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-2">
                <h2 className="font-semibold text-dark">📧 Forward Emails Straight to Vault (Optional)</h2>
                <p className="text-xs text-dark opacity-70">
                  Using free Cloudflare Email Routing on your domain, you can also attach a tiny Email Worker
                  (for example <span className="font-mono">vault@your-domain</span>) that forwards any PDF or
                  photo attachment straight to <span className="font-mono">/api/vault/ingest</span> using a
                  Share Token from above — so forwarding an email from Gmail, Outlook, or Apple Mail files it
                  automatically into your private Owner Vault.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-4">
                <div>
                  <h2 className="font-semibold text-dark">💾 1-Click Property Backup &amp; Document Export</h2>
                  <p className="text-xs text-dark opacity-65 mt-1">
                    Your data belongs 100% to you. Download all important documents (Certificates of Title,
                    quotes, invoices, manuals) and every farm log in one click — no lock-in, ever.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => window.location.assign('/api/vault/backup?format=zip')}
                    className="text-left flex flex-col justify-between bg-primary text-white rounded-xl p-4 hover:bg-primary/90 transition shadow-sm"
                  >
                    <div>
                      <p className="font-semibold text-sm">📥 Download Important Docs &amp; Records (.zip)</p>
                      <p className="text-xs opacity-80 mt-1">
                        Includes all PDFs, Certificates of Title, quotes, invoices, manuals, plus every bore
                        log, harvest record, tradie contact, equipment item &amp; agent memory.
                      </p>
                    </div>
                    <span className="text-xs font-medium underline mt-3">Recommended backup →</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.location.assign('/api/vault/backup?format=zip&includePhotos=1')}
                    className="text-left flex flex-col justify-between bg-white text-dark border border-primary/30 rounded-xl p-4 hover:border-primary transition"
                  >
                    <div>
                      <p className="font-semibold text-sm">🖼️ Download Docs + Photos (.zip)</p>
                      <p className="text-xs opacity-65 mt-1">
                        Includes everything above plus uploaded photos (up to 45 MB per browser download;
                        larger photo archives can be synced straight from Cloudflare R2).
                      </p>
                    </div>
                    <span className="text-xs font-medium text-primary underline mt-3">
                      Download with photos →
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light">
                  <div>
                    <p className="text-xs font-semibold text-dark">Quick Records Snapshot (.json)</p>
                    <p className="text-[11px] text-dark opacity-55">
                      Lightweight text-only backup of every database table (takes less than 1 second).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.location.assign('/api/vault/backup?format=json')}
                    className="px-4 py-2 rounded-lg border border-light text-xs font-medium text-dark hover:border-primary transition"
                  >
                    📄 Download Records JSON
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-2.5">
                <h3 className="font-semibold text-dark text-sm">🛡️ Simple Backup Routine (Takes 1 Minute Twice a Year)</h3>
                <ul className="text-xs text-dark opacity-75 space-y-1.5 list-disc list-inside">
                  <li>
                    <strong>Individual docs anytime:</strong> Open the <em>Vault &amp; Quotes</em> tab, search
                    for any document (e.g. &quot;Certificate of Title&quot; or &quot;Davey pump&quot;), and tap{' '}
                    <strong>Download</strong> to save the original file straight to your phone or computer.
                  </li>
                  <li>
                    <strong>Twice a year (e.g. firebreak season &amp; EOFY):</strong> Tap{' '}
                    <strong>Download Important Docs &amp; Records (.zip)</strong> above and save it to your
                    Google Drive, iCloud Drive, or a USB stick in the filing cabinet.
                  </li>
                  <li>
                    <strong>Built-in cloud safety:</strong> Cloudflare D1 keeps automatic 30-day Time Travel
                    restore points, and Cloudflare R2 stores your files with 99.999999999% durability and $0
                    download fees.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        <footer className="text-center text-sm text-dark opacity-40 py-8 border-t border-light">
          <p>
            {config.propertyName} · {config.location.region}
          </p>
        </footer>
      </main>
    </PrivateGate>
  )
}
