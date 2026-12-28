'use client'
import { useState, useEffect } from 'react'
import Nav from '@/components/Nav'
import EditSidebar from '@/components/EditSidebar'
import PageAgentPanel from '@/components/PageAgentPanel'
import config from '@/config'
import { apiGet, apiPost } from '@/lib/api'
import { useAuth } from '@/lib/auth'

interface BoreReading {
  id?: string
  year: number
  month: string
  depth: string
  note?: string
}

interface WaterEquipment {
  id: string
  name: string
  brand_model?: string | null
  purchased_from?: string | null
  notes?: string | null
}

interface WaterContact {
  id: string
  name: string
  business?: string | null
  role?: string | null
  phone?: string | null
  notes?: string | null
}

const defaultReadings: BoreReading[] = [
  { year: 2025, month: 'Jan', depth: '0.0', note: 'First reading — add yours here' },
]

const measurementMethod = `Lower the 17.5 m knotted rope kit down the bore until wet.
Depth below ground = 17.5 m MINUS wet metres of rope MINUS 1 m (to measure from ground level down).
Note: When summer depth reaches ~12–13 m, restrict shed timer sessions to 15 minutes (minimum) and add overnight pumping so groundwater can recharge while keeping the elevated tank full.`

const waterConfig = {
  hasBore: true,
  hasTank: true,
  hasRainfall: false,
  boreContactName: 'Think Water Capes Region (Commonage Road)',
  boreContactNote: 'Ask for Amanda and the team and mention Rijidij (formerly Beth McDonald) — they have our unique modified Sun Mill bore and gravity-fed reticulation setup on record.',
}

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export default function WaterPage() {
  const { isOwner } = useAuth()
  const [readings, setReadings] = useState<BoreReading[]>(defaultReadings)
  const [equipment, setEquipment] = useState<WaterEquipment[]>([])
  const [contacts, setContacts] = useState<WaterContact[]>([])
  const [newReading, setNewReading] = useState({ month: 'Jan', year: new Date().getFullYear(), depth: '', note: '' })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const loadReadings = async () => {
    const data = await apiGet<BoreReading[]>('/api/bore-readings')
    if (data && data.length > 0) setReadings(data)
  }

  const loadOwnerWaterDetails = async () => {
    const [eq, ct] = await Promise.all([
      apiGet<WaterEquipment[]>('/api/equipment?domain=water'),
      apiGet<WaterContact[]>('/api/contacts?domain=water'),
    ])
    if (eq) setEquipment(eq)
    if (ct) setContacts(ct)
  }

  useEffect(() => {
    let active = true
    apiGet<BoreReading[]>('/api/bore-readings').then((data) => {
      if (active && data && data.length > 0) setReadings(data)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isOwner) return
    let active = true
    Promise.all([
      apiGet<WaterEquipment[]>('/api/equipment?domain=water'),
      apiGet<WaterContact[]>('/api/contacts?domain=water'),
    ]).then(([eq, ct]) => {
      if (!active) return
      if (eq) setEquipment(eq)
      if (ct) setContacts(ct)
    })
    return () => {
      active = false
    }
  }, [isOwner])

  const saveReading = async () => {
    if (!newReading.depth) return
    setSaving(true)
    const res = await apiPost('/api/bore-readings', newReading)
    if (res.ok) {
      await loadReadings()
      setNewReading({ month: 'Jan', year: new Date().getFullYear(), depth: '', note: '' })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
    setSaving(false)
  }

  const latestReading = readings[0]
  const latestDepth = parseFloat(latestReading?.depth || '0')
  const waterLevel = latestDepth < 10 ? 'Good' : latestDepth < 12 ? 'Normal' : 'Low'
  const levelColour = latestDepth < 10 ? 'text-green-600' : latestDepth < 12 ? 'text-amber-500' : 'text-red-500'

  return (
    <main className="min-h-screen bg-light">
      <Nav />

      <div className="bg-primary text-white px-6 py-10">
        <div className="max-w-3xl mx-auto">
          <div className="text-4xl mb-3">💧</div>
          <h1 className="text-3xl font-bold">Water, Bore &amp; Reticulation</h1>
          <p className="mt-2 opacity-75">Bore levels, pumps, tanks, reticulation and local contacts</p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-10">
        {/* Page-Embedded Bore & Reticulation Specialist (visible to signed-in owner) */}
        <PageAgentPanel
          domain="water"
          defaultOpen
          onDataLearned={() => {
            void loadOwnerWaterDetails()
            void loadReadings()
          }}
        />

        {waterConfig.hasBore && latestReading && (
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
            <h2 className="text-lg font-semibold text-dark mb-4">Latest Bore Reading</h2>
            <div className="flex items-end gap-4">
              <div>
                <span className="text-5xl font-bold text-primary">{latestReading.depth}m</span>
                <span className="text-dark opacity-50 ml-2">below ground</span>
              </div>
              <div className="pb-2">
                <span className={`text-lg font-semibold ${levelColour}`}>{waterLevel}</span>
                <p className="text-sm text-dark opacity-50">{latestReading.month} {latestReading.year}</p>
              </div>
            </div>
            {latestReading.note && (
              <p className="mt-4 text-sm bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800">
                ⚠️ {latestReading.note}
              </p>
            )}
          </div>
        )}

        {/* Saved Pumps, Tanks & Retic Equipment (owner-only from D1) */}
        {isOwner && equipment.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
            <h2 className="text-lg font-semibold text-dark mb-4">⚙️ Pumps, Tanks &amp; Reticulation Gear</h2>
            <div className="divide-y divide-light">
              {equipment.map((eq) => (
                <div key={eq.id} className="py-3">
                  <p className="font-medium text-dark">
                    {eq.name}
                    {eq.brand_model && <span className="text-primary font-normal"> — {eq.brand_model}</span>}
                  </p>
                  {eq.purchased_from && (
                    <p className="text-xs text-secondary mt-0.5">Bought from: {eq.purchased_from}</p>
                  )}
                  {eq.notes && <p className="text-sm text-dark opacity-60 mt-1">{eq.notes}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {waterConfig.hasBore && (
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
            <h2 className="text-lg font-semibold text-dark mb-3">How to Measure</h2>
            <p className="text-sm text-dark opacity-70 whitespace-pre-line">{measurementMethod}</p>
          </div>
        )}

        {waterConfig.hasBore && (
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
            <h2 className="text-lg font-semibold text-dark mb-4">Historical Readings</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-light">
                    <th className="text-left py-2 pr-4 text-dark opacity-50 font-medium">Year</th>
                    {months.map(m => (
                      <th key={m} className="text-center py-2 px-1 text-dark opacity-50 font-medium">{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from(new Set(readings.map(r => r.year)))
                    .sort((a, b) => b - a)
                    .map(year => (
                      <tr key={year} className="border-b border-light hover:bg-light/50">
                        <td className="py-2 pr-4 font-medium text-dark">{year}</td>
                        {months.map(month => {
                          const reading = readings.find(r => r.year === year && r.month === month)
                          return (
                            <td key={month} className="text-center py-2 px-1">
                              {reading ? (
                                <span className="text-primary font-medium" title={reading.note || ''}>
                                  {reading.depth}
                                </span>
                              ) : (
                                <span className="text-dark opacity-20">—</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {waterConfig.hasBore && (
          <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
            <h2 className="text-lg font-semibold text-dark mb-3">Who to Call</h2>
            {isOwner && contacts.length > 0 ? (
              <div className="divide-y divide-light">
                {contacts.map((c) => (
                  <div key={c.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <p className="font-medium text-dark">
                        {c.name}
                        {c.business && <span className="opacity-60 font-normal"> · {c.business}</span>}
                      </p>
                      {c.role && <p className="text-xs text-secondary">{c.role}</p>}
                      {c.notes && <p className="text-sm text-dark opacity-60 mt-1">{c.notes}</p>}
                    </div>
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="text-sm text-primary font-medium underline whitespace-nowrap">
                        📞 {c.phone}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <>
                <p className="font-medium text-dark">{waterConfig.boreContactName}</p>
                <p className="text-sm text-dark opacity-60 mt-1">{waterConfig.boreContactNote}</p>
              </>
            )}
          </div>
        )}

      </div>

      <footer className="text-center text-sm text-dark opacity-40 py-8">
        {config.propertyName} · {config.location.region}
      </footer>

      {/* Edit Sidebar */}
      <EditSidebar pageName="Water">
        <div className="space-y-4">
          <h3 className="font-semibold text-dark">Add Bore Reading</h3>

          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Month</label>
            <select
              value={newReading.month}
              onChange={e => setNewReading({...newReading, month: e.target.value})}
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            >
              {months.map(m => <option key={m}>{m}</option>)}
            </select>
          </div>

          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Year</label>
            <input
              type="number"
              value={newReading.year}
              onChange={e => setNewReading({...newReading, year: parseInt(e.target.value)})}
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Depth (metres below ground)</label>
            <input
              type="text"
              value={newReading.depth}
              onChange={e => setNewReading({...newReading, depth: e.target.value})}
              placeholder="eg. 11.5"
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="text-xs text-dark opacity-50 block mb-1">Note (optional)</label>
            <textarea
              value={newReading.note}
              onChange={e => setNewReading({...newReading, note: e.target.value})}
              placeholder="Any notes about this reading"
              rows={3}
              className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <button
            onClick={saveReading}
            disabled={saving || !newReading.depth}
            className="w-full bg-primary text-white rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
          >
            {saving ? 'Saving...' : saved ? '✅ Saved!' : '+ Add Reading'}
          </button>
        </div>
      </EditSidebar>

    </main>
  )
}
