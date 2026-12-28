'use client'
import { useState, useEffect } from 'react'
import Nav from '@/components/Nav'
import PageBanner from '@/components/PageBanner'
import EditSidebar from '@/components/EditSidebar'
import PageAgentPanel from '@/components/PageAgentPanel'
import config from '@/config'
import { apiGet, apiPost, getPageContent, savePageContent } from '@/lib/api'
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

interface RainwaterTankContent {
  summary?: string
  pumpNotes?: string
  sumpNotes?: string
  powerOutageNotes?: string
}

const defaultRainwater: Required<RainwaterTankContent> = {
  summary:
    'The House and Cabinay run off clean rainwater pumped from the concrete rainwater tank. Rainwater supply is completely separate from the garden bore system.',
  pumpNotes:
    'Electric pressure pump sits in the fern garden. If tap water stops unexpectedly, turn the pump OFF at the switch and back ON to reset it.',
  sumpNotes:
    'Flush the rainwater tank sump after cleaning gutters, at the start of summer, and after the first rains — unscrew the end cap and open the gate valve slowly at first.',
  powerOutageNotes:
    'Because house rainwater relies on the electric pump, there is no house tap water during a power outage — fill buckets or saucepans from the gravity-fed bore taps for flushing toilets or making a cuppa.',
}

const defaultReadings: BoreReading[] = [
  { year: 2025, month: 'Oct', depth: '8.3', note: 'Latest recorded reading' },
]

const measurementMethod = `Lower the 17.5 m knotted rope kit down the bore until wet.
Depth below ground = 17.5 m MINUS wet metres of rope MINUS 1 m (to measure from ground level down).
Note: When summer depth reaches ~12–13 m, restrict shed timer sessions to 15 minutes (minimum) and add overnight pumping so groundwater can recharge while keeping the elevated tank full.`

const waterConfig = {
  hasBore: true,
  hasTank: true,
  boreContactName: 'Think Water Capes Region (Commonage Road)',
  boreContactNote:
    'Ask for Amanda and the team and mention Rijidij (formerly Beth McDonald) — they have our unique modified Sun Mill bore and gravity-fed reticulation setup on record.',
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function isRainwaterEquipment(eq: WaterEquipment): boolean {
  const text = `${eq.name} ${eq.brand_model ?? ''} ${eq.notes ?? ''}`.toLowerCase()
  return /\brain\s*water\b|\bconcrete\s+rw\b|\bsump\b/.test(text)
}

export default function WaterPage() {
  const { isOwner } = useAuth()
  const [readings, setReadings] = useState<BoreReading[]>(defaultReadings)
  const [equipment, setEquipment] = useState<WaterEquipment[]>([])
  const [contacts, setContacts] = useState<WaterContact[]>([])
  const [rainwater, setRainwater] = useState<Required<RainwaterTankContent>>(defaultRainwater)
  const [editRainwater, setEditRainwater] = useState<Required<RainwaterTankContent>>(defaultRainwater)
  const [newReading, setNewReading] = useState({
    month: 'Jan',
    year: new Date().getFullYear(),
    depth: '',
    note: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [savingTank, setSavingTank] = useState(false)
  const [savedTank, setSavedTank] = useState(false)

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
    Promise.all([
      apiGet<BoreReading[]>('/api/bore-readings'),
      getPageContent<RainwaterTankContent>('water'),
    ]).then(([boreData, waterContent]) => {
      if (!active) return
      if (boreData && boreData.length > 0) setReadings(boreData)
      if (waterContent) {
        const merged: Required<RainwaterTankContent> = {
          summary: waterContent.summary?.trim() || defaultRainwater.summary,
          pumpNotes: waterContent.pumpNotes?.trim() || defaultRainwater.pumpNotes,
          sumpNotes: waterContent.sumpNotes?.trim() || defaultRainwater.sumpNotes,
          powerOutageNotes: waterContent.powerOutageNotes?.trim() || defaultRainwater.powerOutageNotes,
        }
        setRainwater(merged)
        setEditRainwater(merged)
      }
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

  const saveRainwaterNotes = async () => {
    setSavingTank(true)
    const ok = await savePageContent<RainwaterTankContent>('water', editRainwater)
    if (ok) {
      setRainwater(editRainwater)
      setSavedTank(true)
      setTimeout(() => setSavedTank(false), 2000)
    }
    setSavingTank(false)
  }

  const rainwaterEquipment = equipment.filter(isRainwaterEquipment)
  const boreEquipment = equipment.filter((eq) => !isRainwaterEquipment(eq))

  const latestReading = readings[0]
  const latestDepth = parseFloat(latestReading?.depth || '0')
  const waterLevel = latestDepth < 10 ? 'Good' : latestDepth < 12 ? 'Normal' : 'Low'
  const levelColour =
    latestDepth < 10 ? 'text-green-600' : latestDepth < 12 ? 'text-amber-500' : 'text-red-500'

  return (
    <main className="min-h-screen bg-light">
      <Nav />

      <PageBanner
        pageKey="water"
        emoji="💧"
        title="Water, Bore & Rainwater"
        subtitle="Two separate systems: Tank Rainwater (house supply) & Bore Water (gardens & reticulation)"
      />

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-12">
        {/* Page-Embedded Plumbo Specialist (visible to signed-in owner) */}
        <PageAgentPanel
          domain="water"
          defaultOpen
          onDataLearned={() => {
            void loadOwnerWaterDetails()
            void loadReadings()
          }}
        />

        {/* Quick Jump Links */}
        <div className="flex flex-wrap gap-2">
          <a
            href="#rainwater-tank"
            className="px-4 py-2 rounded-xl bg-white border border-light text-sm font-medium text-dark hover:border-primary transition shadow-sm"
          >
            🌧️ Tank Rainwater (House Supply)
          </a>
          <a
            href="#bore-water"
            className="px-4 py-2 rounded-xl bg-white border border-light text-sm font-medium text-dark hover:border-primary transition shadow-sm"
          >
            💧 Bore Water &amp; Reticulation
          </a>
        </div>

        {/* ================================================================ */}
        {/* SECTION 1: TANK RAINWATER (HOUSE SUPPLY) — ALWAYS SEPARATE       */}
        {/* ================================================================ */}
        {waterConfig.hasTank && (
          <section id="rainwater-tank" className="space-y-6 scroll-mt-6">
            <div className="flex items-center gap-3 border-b border-primary/20 pb-3">
              <span className="text-3xl">🌧️</span>
              <div>
                <h2 className="text-2xl font-bold text-dark">Tank Rainwater (House Supply)</h2>
                <p className="text-xs text-dark/55">
                  Drinking, showers, kitchen &amp; household supply — separate from bore water
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-light p-6 space-y-4">
              <p className="text-sm text-dark/80 leading-relaxed">{rainwater.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="bg-light/60 rounded-xl p-4 border border-light space-y-1">
                  <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                    ⚡ Rainwater Pump &amp; Reset
                  </p>
                  <p className="text-xs text-dark/75 leading-relaxed">{rainwater.pumpNotes}</p>
                </div>
                <div className="bg-light/60 rounded-xl p-4 border border-light space-y-1">
                  <p className="text-xs font-semibold text-primary uppercase tracking-wide">
                    🪣 Tank Sump &amp; First-Flush
                  </p>
                  <p className="text-xs text-dark/75 leading-relaxed">{rainwater.sumpNotes}</p>
                </div>
              </div>

              {rainwater.powerOutageNotes && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
                  <strong>💡 Power outage tip:</strong> {rainwater.powerOutageNotes}
                </div>
              )}
            </div>

            {isOwner && rainwaterEquipment.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
                <h3 className="text-base font-semibold text-dark mb-3">
                  ⚙️ Rainwater Tank Equipment
                </h3>
                <div className="divide-y divide-light">
                  {rainwaterEquipment.map((eq) => (
                    <div key={eq.id} className="py-3">
                      <p className="font-medium text-dark text-sm">
                        {eq.name}
                        {eq.brand_model && (
                          <span className="text-primary font-normal"> — {eq.brand_model}</span>
                        )}
                      </p>
                      {eq.purchased_from && (
                        <p className="text-xs text-secondary mt-0.5">
                          Supplier: {eq.purchased_from}
                        </p>
                      )}
                      {eq.notes && (
                        <p className="text-xs text-dark/65 mt-1 leading-relaxed">{eq.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* SECTION 2: BORE WATER & RETICULATION — ALWAYS SEPARATE           */}
        {/* ================================================================ */}
        {waterConfig.hasBore && (
          <section id="bore-water" className="space-y-6 scroll-mt-6">
            <div className="flex items-center gap-3 border-b border-primary/20 pb-3">
              <span className="text-3xl">💧</span>
              <div>
                <h2 className="text-2xl font-bold text-dark">Bore Water &amp; Reticulation</h2>
                <p className="text-xs text-dark/55">
                  Underground bore, elevated gravity tank, garden taps &amp; reticulation zones
                </p>
              </div>
            </div>

            {latestReading && (
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
                <h3 className="text-lg font-semibold text-dark mb-4">Latest Bore Reading</h3>
                <div className="flex items-end gap-4">
                  <div>
                    <span className="text-5xl font-bold text-primary">{latestReading.depth}m</span>
                    <span className="text-dark opacity-50 ml-2">below ground</span>
                  </div>
                  <div className="pb-2">
                    <span className={`text-lg font-semibold ${levelColour}`}>{waterLevel}</span>
                    <p className="text-sm text-dark opacity-50">
                      {latestReading.month} {latestReading.year}
                    </p>
                  </div>
                </div>
                {latestReading.note && (
                  <p className="mt-4 text-sm bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800">
                    ⚠️ {latestReading.note}
                  </p>
                )}
              </div>
            )}

            {isOwner && boreEquipment.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
                <h3 className="text-base font-semibold text-dark mb-3">
                  ⚙️ Bore, Elevated Tank &amp; Reticulation Gear
                </h3>
                <div className="divide-y divide-light">
                  {boreEquipment.map((eq) => (
                    <div key={eq.id} className="py-3">
                      <p className="font-medium text-dark text-sm">
                        {eq.name}
                        {eq.brand_model && (
                          <span className="text-primary font-normal"> — {eq.brand_model}</span>
                        )}
                      </p>
                      {eq.purchased_from && (
                        <p className="text-xs text-secondary mt-0.5">
                          Supplier: {eq.purchased_from}
                        </p>
                      )}
                      {eq.notes && (
                        <p className="text-xs text-dark/65 mt-1 leading-relaxed">{eq.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
              <h3 className="text-lg font-semibold text-dark mb-3">How to Measure Bore Depth</h3>
              <p className="text-sm text-dark opacity-70 whitespace-pre-line">
                {measurementMethod}
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
              <h3 className="text-lg font-semibold text-dark mb-4">Historical Bore Readings</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-light">
                      <th className="text-left py-2 pr-4 text-dark opacity-50 font-medium">Year</th>
                      {months.map((m) => (
                        <th
                          key={m}
                          className="text-center py-2 px-1 text-dark opacity-50 font-medium"
                        >
                          {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from(new Set(readings.map((r) => r.year)))
                      .sort((a, b) => b - a)
                      .map((year) => (
                        <tr key={year} className="border-b border-light hover:bg-light/50">
                          <td className="py-2 pr-4 font-medium text-dark">{year}</td>
                          {months.map((month) => {
                            const reading = readings.find(
                              (r) => r.year === year && r.month === month,
                            )
                            return (
                              <td key={month} className="text-center py-2 px-1">
                                {reading ? (
                                  <span
                                    className="text-primary font-medium"
                                    title={reading.note || ''}
                                  >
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

            <div className="bg-white rounded-2xl shadow-sm border border-light p-6">
              <h3 className="text-lg font-semibold text-dark mb-3">Who to Call (Water &amp; Bore)</h3>
              {isOwner && contacts.length > 0 ? (
                <div className="divide-y divide-light">
                  {contacts.map((c) => (
                    <div key={c.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-dark">
                          {c.name}
                          {c.business && (
                            <span className="opacity-60 font-normal"> · {c.business}</span>
                          )}
                        </p>
                        {c.role && <p className="text-xs text-secondary">{c.role}</p>}
                        {c.notes && <p className="text-sm text-dark opacity-60 mt-1">{c.notes}</p>}
                      </div>
                      {c.phone && (
                        <a
                          href={`tel:${c.phone}`}
                          className="text-sm text-primary font-medium underline whitespace-nowrap"
                        >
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
          </section>
        )}
      </div>

      <footer className="text-center text-sm text-dark opacity-40 py-8">
        {config.propertyName} · {config.location.region}
      </footer>

      {/* Edit Sidebar */}
      <EditSidebar pageName="Water">
        <div className="space-y-8">
          {/* Section A: Bore Reading */}
          <div className="space-y-4 pb-6 border-b border-light">
            <h3 className="font-semibold text-dark">💧 Add Bore Reading</h3>

            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Month</label>
              <select
                value={newReading.month}
                onChange={(e) => setNewReading({ ...newReading, month: e.target.value })}
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              >
                {months.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Year</label>
              <input
                type="number"
                value={newReading.year}
                onChange={(e) => setNewReading({ ...newReading, year: parseInt(e.target.value) })}
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">
                Depth (metres below ground)
              </label>
              <input
                type="text"
                value={newReading.depth}
                onChange={(e) => setNewReading({ ...newReading, depth: e.target.value })}
                placeholder="eg. 11.5"
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Note (optional)</label>
              <textarea
                value={newReading.note}
                onChange={(e) => setNewReading({ ...newReading, note: e.target.value })}
                placeholder="Any notes about this reading"
                rows={2}
                className="w-full border border-light rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary resize-none"
              />
            </div>

            <button
              onClick={() => void saveReading()}
              disabled={saving || !newReading.depth}
              className="w-full bg-primary text-white rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : saved ? '✅ Saved!' : '+ Add Bore Reading'}
            </button>
          </div>

          {/* Section B: Rainwater Tank Notes */}
          <div className="space-y-3">
            <h3 className="font-semibold text-dark">🌧️ Tank Rainwater Notes</h3>
            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Overview</label>
              <textarea
                value={editRainwater.summary}
                onChange={(e) => setEditRainwater({ ...editRainwater, summary: e.target.value })}
                rows={3}
                className="w-full border border-light rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-primary resize-none"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Pump &amp; Reset Notes</label>
              <textarea
                value={editRainwater.pumpNotes}
                onChange={(e) => setEditRainwater({ ...editRainwater, pumpNotes: e.target.value })}
                rows={3}
                className="w-full border border-light rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-primary resize-none"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Sump / First-Flush</label>
              <textarea
                value={editRainwater.sumpNotes}
                onChange={(e) => setEditRainwater({ ...editRainwater, sumpNotes: e.target.value })}
                rows={3}
                className="w-full border border-light rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-primary resize-none"
              />
            </div>
            <div>
              <label className="text-xs text-dark opacity-50 block mb-1">Power Outage Tip</label>
              <textarea
                value={editRainwater.powerOutageNotes}
                onChange={(e) =>
                  setEditRainwater({ ...editRainwater, powerOutageNotes: e.target.value })
                }
                rows={2}
                className="w-full border border-light rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-primary resize-none"
              />
            </div>
            <button
              onClick={() => void saveRainwaterNotes()}
              disabled={savingTank}
              className="w-full border border-primary text-primary rounded-lg py-2 text-sm font-medium hover:bg-primary/5 transition disabled:opacity-50"
            >
              {savingTank ? 'Saving...' : savedTank ? '✅ Rainwater Notes Saved!' : 'Save Rainwater Notes'}
            </button>
          </div>
        </div>
      </EditSidebar>
    </main>
  )
}
