import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  confirmPeriodsGated, homeState, loadSettings, money, pendingCheck, resolveCheck, streakCount,
  undoConfirm, uploadProof, type HomeRow, type Settings,
} from '../lib/api'
import { readProof } from '../lib/read'
import { ArrowIcon, CheckIcon, GoalGlyph } from '../components/icons'

const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })

// Dates are shown and typed the way he writes them: day first, always. The
// phone's own date picker follows the device's locale, which can flip to
// month first, so this field is plain text in dd/mm/yyyy and converted here.
function auDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

function auToIso(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCDate() !== day || d.getUTCMonth() !== month - 1) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// A proof has to be recent: a transfer from weeks ago is not proof of this
// payment. One week back covers a payment confirmed a few days late.
function proofIsRecent(date: string): boolean {
  const d = new Date(date + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return false
  const days = (Date.now() - d.getTime()) / 86400000
  return days >= -1 && days <= 7
}

// What is wrong with what was read, in his words, or null when it lines up.
function proofMismatch(read: { amount: string; date: string }, expected: number | null): string | null {
  const cents = read.amount ? Math.round(Number(read.amount) * 100) : null
  if (expected != null && (cents == null || cents !== expected)) {
    return `That is not ${money(expected)}.`
  }
  const iso = auToIso(read.date)
  if (!iso) {
    return 'That date needs to be dd/mm/yyyy.'
  }
  const days = (Date.now() - new Date(iso + 'T00:00:00').getTime()) / 86400000
  if (days < -1) {
    return 'That date is in the future.'
  }
  if (!proofIsRecent(iso)) {
    return 'That transfer is more than a week old.'
  }
  return null
}

export default function Home() {
  const [rows, setRows] = useState<HomeRow[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [undo, setUndo] = useState<{ ids: string[]; label: string } | null>(null)
  const [raise, setRaise] = useState<HomeRow | null>(null)
  const [raiseValue, setRaiseValue] = useState('')
  const [raiseBusy, setRaiseBusy] = useState(false)
  const [raiseError, setRaiseError] = useState('')
  const [streak, setStreak] = useState(0)
  const [proof, setProof] = useState<{ row: HomeRow; checkId: string } | null>(null)
  const [proofPhoto, setProofPhoto] = useState<Blob | null>(null)
  const [proofPreview, setProofPreview] = useState('')
  const [proofReading, setProofReading] = useState(false)
  const [proofRead, setProofRead] = useState<{ amount: string; date: string; ambiguous: boolean } | null>(null)
  const [proofBusy, setProofBusy] = useState(false)
  const [proofError, setProofError] = useState('')
  const undoTimer = useRef<number | null>(null)

  const load = useCallback(async () => {
    try {
      const [s, h, st] = await Promise.all([loadSettings(), homeState(), streakCount()])
      setStreak(st)
      setSettings(s)
      setRows(h)
      setSelected(new Set())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your payments.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => () => { if (undoTimer.current) window.clearTimeout(undoTimer.current) }, [])

  const currency = settings?.currency ?? 'AUD'
  const due = rows.filter((r) => r.due_today && r.period_status === 'due')
  const totalDue = due.reduce((n, r) => n + (r.amount_cents ?? 0), 0)
  const selectedDue = due.filter((r) => selected.has(r.goal_id))
  const selectedTotal = selectedDue.reduce((n, r) => n + (r.amount_cents ?? 0), 0)
  const allConfirmed = rows.length > 0 && due.length === 0

  function toggle(goalId: string) {
    if (navigator.vibrate) navigator.vibrate(8)
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(goalId)) next.delete(goalId)
      else next.add(goalId)
      return next
    })
  }

  // Every confirm goes through the gate. Most payments go straight through; the
  // database can stop one and ask for proof instead, and the app has no way to
  // know in advance which one.
  async function confirm() {
    const picked = selectedDue.filter((r) => r.period_id)
    if (!picked.length) return
    const ids = picked.map((r) => r.period_id!)
    const amounts = picked.map((r) => r.amount_cents ?? 0)
    const label = picked.length === 1 ? picked[0].name : `${picked.length} payments`
    try {
      const results = await confirmPeriodsGated(ids, amounts)
      const done = results.filter((r) => !r.needs_proof)
      const stopped = results.filter((r) => r.needs_proof)
      if (done.length) {
        if (navigator.vibrate) navigator.vibrate([12, 40, 12])
        setUndo({ ids: done.map((r) => r.period_id), label })
        if (undoTimer.current) window.clearTimeout(undoTimer.current)
        undoTimer.current = window.setTimeout(() => setUndo(null), 10000)
      }
      if (stopped.length) {
        const row = picked.find((r) => r.period_id === stopped[0].period_id)!
        await openProof(row)
      }
      setSelected(new Set())
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm that.')
    }
  }

  async function openProof(row: HomeRow) {
    if (!row.period_id) return
    setProofError('')
    setProofPhoto(null)
    setProofPreview('')
    setProofRead(null)
    try {
      const check = await pendingCheck(row.period_id)
      if (!check) {
        setError('That payment is waiting on a proof that is not there. Try again.')
        return
      }
      setProof({ row, checkId: check.id })
    } catch (e) {
      setProofError(e instanceof Error ? e.message : 'Could not open the proof.')
    }
  }

  async function onProofPhoto(file: File | null) {
    if (!file) return
    setProofPhoto(file)
    setProofPreview(URL.createObjectURL(file))
    setProofReading(true)
    setProofError('')
    setProofRead(null)
    try {
      const read = await readProof(file)
      setProofRead({
        amount: read.amount_cents != null ? (read.amount_cents / 100).toFixed(2) : '',
        date: read.date ? auDate(read.date) : '',
        ambiguous: read.ambiguous,
      })
    } catch {
      setProofError('Could not read that photo. You can type it in, or say you cannot show it.')
      setProofRead({ amount: '', date: '', ambiguous: false })
    } finally {
      setProofReading(false)
    }
  }

  async function sendProof(verified: boolean) {
    if (!proof) return
    setProofBusy(true)
    setProofError('')
    try {
      let path: string | null = null
      if (proofPhoto) path = await uploadProof(proof.row.period_id!, proofPhoto)
      const readAmount = proofRead && proofRead.amount ? Math.round(Number(proofRead.amount) * 100) : null
      const readDate = proofRead && proofRead.date ? auToIso(proofRead.date) : null
      const expected = proof.row.amount_cents ?? 0
      const amountOk = readAmount != null && readAmount === expected
      // A proof is only good for the payment it shows: an old transfer cannot be
      // reused, so a date more than a week before today fails the match too.
      const dateOk = readDate != null && proofIsRecent(readDate)
      const matched = amountOk && dateOk
      await resolveCheck(proof.checkId, path, readAmount, readDate, matched, verified && matched)
      if (navigator.vibrate) navigator.vibrate(verified ? [12, 40, 12] : 20)
      setProof(null)
      await load()
    } catch (e) {
      setProofError(e instanceof Error ? e.message : 'Could not send that.')
    } finally {
      setProofBusy(false)
    }
  }

  // Tapping the amount opens the extra contribution sheet. The random amount is
  // the floor: he can put more on top, never less.
  function openRaise(r: HomeRow) {
    if (navigator.vibrate) navigator.vibrate(8)
    setRaise(r)
    setRaiseValue(r.amount_cents != null ? (r.amount_cents / 100).toFixed(2) : '')
    setRaiseError('')
  }

  async function confirmRaised() {
    if (!raise || !raise.period_id) return
    const cents = Math.round(Number(raiseValue) * 100)
    if (!Number.isFinite(cents) || cents <= 0) {
      setRaiseError('Enter an amount.')
      return
    }
    if (raise.amount_cents != null && cents < raise.amount_cents) {
      setRaiseError('That is less than the payment. Extra goes on top, not instead.')
      return
    }
    setRaiseBusy(true)
    setRaiseError('')
    try {
      const results = await confirmPeriodsGated([raise.period_id], [cents])
      const row = raise
      const stopped = results.some((r) => r.needs_proof)
      setRaise(null)
      if (stopped) {
        await openProof(row)
      } else if (results.length) {
        if (navigator.vibrate) navigator.vibrate([12, 40, 12])
        const label = `${row.name} at ${money(cents, currency)}`
        setUndo({ ids: [row.period_id!], label })
        if (undoTimer.current) window.clearTimeout(undoTimer.current)
        undoTimer.current = window.setTimeout(() => setUndo(null), 10000)
      } else {
        setRaiseError('That payment has already gone through.')
        return
      }
      await load()
    } catch (e) {
      setRaiseError(e instanceof Error ? e.message : 'Could not confirm that.')
    } finally {
      setRaiseBusy(false)
    }
  }

  async function doUndo() {
    if (!undo) return
    await undoConfirm(undo.ids)
    setUndo(null)
    await load()
  }

  const today = useMemo(() => new Date().toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }), [])

  return (
    <div className="screen">
      <div className="appbar">
        <span className="wordmark">stash.</span>
        <span className="date">{today}</span>
      </div>

      <div className="total-block">
        <div className="total-label">Total due today</div>
        <div className="total-amount">{money(totalDue, currency)}</div>
        <div className="total-sub">{due.length === 0 ? 'Nothing outstanding' : `${due.length} payment${due.length === 1 ? '' : 's'} waiting`}</div>
        {streak > 0 && <div className="streak">{streak} in a row</div>}
      </div>

      {error && <p className="muted center">{error}</p>}
      {loading && <p className="empty">Loading…</p>}

      {!loading && rows.length === 0 && (
        <div className="empty">
          <p>No goals yet.</p>
          <p className="muted">Set one up and stash. will start handing you random amounts.</p>
        </div>
      )}

      {!loading && rows.length > 0 && (
        <>
          <div className="row-actions">
            <span className="muted" style={{ fontSize: 13 }}>{due.length} due today</span>
            {selected.size > 0
              ? <button className="link muted" onClick={() => setSelected(new Set())}>Clear</button>
              : due.length > 1
                ? <button className="link" onClick={() => setSelected(new Set(due.map((r) => r.goal_id)))}>Select all</button>
                : null}
          </div>

          {rows.map((r) => {
            const isDue = r.due_today && r.period_status === 'due'
            const isDone = r.period_status === 'transferred'
            const on = selected.has(r.goal_id)
            return (
              <div
                key={r.goal_id}
                className={`goal-card${on ? ' selected' : ''}${isDone ? ' done' : ''}`}
              >
                <button
                  className="goal-select"
                  onClick={() => isDue && toggle(r.goal_id)}
                  disabled={!isDue}
                >
                  <span className="goal-icon"><GoalGlyph name={r.icon} /></span>
                  <span className="goal-main">
                    <span className="goal-name">{r.name}</span>
                    <span className="goal-meta">
                      {r.frequency === 'daily' ? 'Daily payment' : 'Weekly payment'}
                      {!r.due_today && r.next_due ? ` · next ${fmtDay(r.next_due)}` : ''}
                      {isDone ? ' · Transferred' : ''}
                    </span>
                    {!r.reachable && (
                      <span className="goal-warning">
                        At {money(r.max_cents, currency)} max a {r.frequency === 'daily' ? 'day' : 'week'} this reaches{' '}
                        {money(r.reach_at_max, currency)} by {fmtDay(r.target_date)} - not {money(r.target_cents, currency)}.
                      </span>
                    )}
                  </span>
                </button>
                {isDone ? (
                  <span className="checkbox on"><CheckIcon /></span>
                ) : isDue ? (
                  <button className="goal-amount-btn" onClick={() => openRaise(r)} aria-label={`Change the amount for ${r.name}`}>
                    {r.amount_cents != null ? money(r.amount_cents, currency) : '—'}
                  </button>
                ) : (
                  <span className="goal-amount muted">{r.amount_cents != null ? money(r.amount_cents, currency) : '—'}</span>
                )}
                {isDue && (
                  <span className={`checkbox${on ? ' on' : ''}`} aria-hidden="true">
                    {on && <CheckIcon />}
                  </span>
                )}
              </div>
            )
          })}

          {allConfirmed && <p className="center muted" style={{ padding: '10px 0 4px' }}>All transfers completed.</p>}

          {selectedDue.length > 0 && (
            <>
              <div className="selection-summary">
                {selectedDue.length} of {due.length} selected
                <div className="selection-amount">{money(selectedTotal, currency)}</div>
              </div>
              <SlideToConfirm amount={money(selectedTotal, currency)} onConfirm={confirm} />
            </>
          )}
        </>
      )}

      {proof && (
        <div className="raise-scrim" onClick={() => { if (!proofBusy) setProof(null) }}>
          <div className="raise-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="raise-title">Prove this one</div>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>
              Every so often stash. asks for proof. Upload a screenshot of the transaction from your bank app - the amount and the date are enough.
            </p>
            {proofPreview ? (
              <div className="proof-drop">
                <img src={proofPreview} alt="The proof you picked" className="proof-thumb" />
              </div>
            ) : (
              <div className="proof-actions">
                {/* Upload only: a bank screenshot is already in the photo
                    library, so the camera is not the way in. No capture flag,
                    which is what makes a phone open the library. */}
                <label className="proof-btn">
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void onProofPhoto(e.target.files?.[0] ?? null)}
                  />
                  Upload a photo
                </label>
              </div>
            )}
            {proofReading && <p className="muted" style={{ fontSize: 13 }}>Reading the amount and date…</p>}
            {proofRead && (
              <>
                <label className="raise-label">Amount</label>
                <input
                  className="raise-input"
                  inputMode="decimal"
                  placeholder="Not read"
                  value={proofRead.amount}
                  onChange={(e) => setProofRead({ ...proofRead, amount: e.target.value })}
                />
                <label className="raise-label" style={{ marginTop: 10 }}>Date</label>
                <input
                  className="raise-input"
                  inputMode="numeric"
                  placeholder="dd/mm/yyyy"
                  value={proofRead.date}
                  onChange={(e) => setProofRead({ ...proofRead, date: e.target.value })}
                />
                {proofMismatch(proofRead, proof.row.amount_cents) && (
                  <p className="raise-error">{proofMismatch(proofRead, proof.row.amount_cents)} Sending it anyway marks this payment unverified.</p>
                )}
              </>
            )}
            {proofError && <p className="raise-error">{proofError}</p>}
            <button
              className="btn primary"
              style={{ marginTop: 14 }}
              disabled={proofBusy || proofReading || !proofPhoto}
              onClick={() => void sendProof(true)}
            >
              {proofBusy ? 'Sending…' : 'This is the transfer'}
            </button>
            <button
              className="link muted"
              style={{ marginTop: 10, width: '100%' }}
              disabled={proofBusy}
              onClick={() => void sendProof(false)}
            >
              I can't show it
            </button>
          </div>
        </div>
      )}

      {raise && (
        <div className="raise-scrim" onClick={() => setRaise(null)}>
          <div className="raise-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="raise-title">{raise.name}</div>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>
              Today's payment is {money(raise.amount_cents ?? 0, currency)}. Add more on top if you want to.
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {[5, 10, 20].map((extra) => (
                <button
                  key={extra}
                  className="raise-chip"
                  onClick={() => {
                    const base = raise.amount_cents ?? 0
                    setRaiseValue(((base + extra * 100) / 100).toFixed(2))
                    setRaiseError('')
                  }}
                >
                  +${extra}
                </button>
              ))}
            </div>
            <label className="raise-label">Amount to transfer</label>
            <input
              className="raise-input"
              inputMode="decimal"
              value={raiseValue}
              onChange={(e) => { setRaiseValue(e.target.value); setRaiseError('') }}
            />
            {raiseError && <p className="raise-error">{raiseError}</p>}
            <button className="btn primary" style={{ marginTop: 14 }} disabled={raiseBusy} onClick={() => void confirmRaised()}>
              {raiseBusy ? 'Confirming…' : `Confirm ${money(Math.round(Number(raiseValue || 0) * 100), currency)}`}
            </button>
            <button className="link muted" style={{ marginTop: 10, width: '100%' }} onClick={() => setRaise(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {undo && (
        <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(var(--tabbar-h) + var(--safe-b) + 12px)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 16, padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 40 }}>
          <span style={{ fontSize: 14 }}>Transferred {undo.label}</span>
          <button className="link" onClick={doUndo}>Undo</button>
        </div>
      )}
    </div>
  )
}

function SlideToConfirm({ amount, onConfirm }: { amount: string; onConfirm: () => void }) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [x, setX] = useState(0)
  const [done, setDone] = useState(false)
  const dragging = useRef(false)

  function maxX() {
    const el = trackRef.current
    return el ? el.clientWidth - 60 : 0
  }

  function down(e: React.PointerEvent) {
    if (done) return
    dragging.current = true
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    setX(Math.max(0, Math.min(maxX(), e.clientX - (trackRef.current?.getBoundingClientRect().left ?? 0) - 30)))
  }
  function move(e: React.PointerEvent) {
    if (!dragging.current || done) return
    setX(Math.max(0, Math.min(maxX(), e.clientX - (trackRef.current?.getBoundingClientRect().left ?? 0) - 30)))
  }
  function up() {
    if (!dragging.current) return
    dragging.current = false
    const limit = maxX()
    if (limit > 0 && x >= limit * 0.9) {
      setDone(true)
      setX(limit)
      onConfirm()
      window.setTimeout(() => { setDone(false); setX(0) }, 900)
    } else {
      setX(0)
    }
  }

  return (
    <div className={`slide${done ? ' done' : ''}`} ref={trackRef} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {!done && <span className="slide-label">Slide to confirm {amount}</span>}
      <div
        className="slide-handle"
        style={{ transform: `translateX(${x}px)`, transition: dragging.current ? 'none' : 'transform 220ms cubic-bezier(.2,.8,.2,1)' }}
        onPointerDown={down}
      >
        {done ? <CheckIcon size={22} /> : <ArrowIcon />}
      </div>
    </div>
  )
}
