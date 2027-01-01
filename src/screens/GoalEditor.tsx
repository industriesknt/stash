import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ICONS, createGoal, deleteGoal, expectedAverage, listGoals, money, recommendedRange,
  scheduledPayments, updateGoal, type Goal,
} from '../lib/api'
import { GoalGlyph } from '../components/icons'
import { auDate, auToIso } from '../lib/dates'
import { useEffect } from 'react'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// Local dates, not UTC: at 2am in Brisbane a UTC date is still yesterday.
const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => localDate(new Date())
const addDays = (d: string, n: number) => {
  const x = new Date(d + 'T00:00:00')
  x.setDate(x.getDate() + n)
  return localDate(x)
}
const SUGGESTIONS = [
  { name: 'Annual savings', icon: 'target', days: 365 },
  { name: 'Emergency fund', icon: 'shield', days: 365 },
  { name: 'New car', icon: 'car', days: 365 },
  { name: 'Holiday', icon: 'beach', days: 180 },
  { name: 'Christmas', icon: 'gift', days: 90 },
]

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function fmtDate(d: string): string {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function GoalEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const from = params.get('from')
  const nav = useNavigate()
  const [existing, setExisting] = useState<Goal | null>(null)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState<string>('target')
  const [target, setTarget] = useState('1000')
  const [kind, setKind] = useState<'target' | 'open'>('target')
  const [start, setStart] = useState(today())
  const [end, setEnd] = useState(addDays(today(), 365))
  // what is in the boxes, in his order; the ISO values above are what is saved
  const [startText, setStartText] = useState(auDate(today()))
  const [endText, setEndText] = useState(auDate(addDays(today(), 365)))

  function putStart(iso: string) { setStart(iso); setStartText(auDate(iso)) }
  function putEnd(iso: string) { setEnd(iso); setEndText(auDate(iso)) }
  const [freq, setFreq] = useState<'daily' | 'weekly'>('daily')
  const [payDay, setPayDay] = useState<number>(new Date().getDay())
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const source = id ?? from
    if (!source) return
    void listGoals().then((gs) => {
      const g = gs.find((x) => x.id === source)
      if (!g) return
      if (id) setExisting(g)
      setKind(g.kind ?? 'target')
      setName(g.name); setIcon(g.icon); setTarget(g.target_cents != null ? String(g.target_cents / 100) : '')
      putStart(g.start_date); if (g.target_date) putEnd(g.target_date); setFreq(g.frequency)
      setPayDay(g.pay_day ?? new Date().getDay())
      setMin(String(g.min_cents / 100)); setMax(String(g.max_cents / 100))
    })
  }, [id, from])

  const targetCents = Math.max(0, Math.round(Number(target || 0) * 100))
  const opportunities = useMemo(() => scheduledPayments(start, end, freq, freq === 'weekly' ? payDay : null), [start, end, freq, payDay])
  const avg = expectedAverage(targetCents, opportunities)
  const rec = recommendedRange(targetCents, opportunities)
  // an open goal has no target to recommend a range from, so it starts on a plain
  // everyday spread and he types over it
  const rangeMin = kind === 'open' ? 1000 : rec.min
  const rangeMax = kind === 'open' ? 10000 : rec.max
  const minCents = Math.round(Number(min || 0) * 100) || rangeMin
  const maxCents = Math.round(Number(max || 0) * 100) || rangeMax
  const rangeMid = Math.round((minCents + maxCents) / 2)
  // what is still to come from today, so the check is honest for a goal already
  // running as well as a brand new one
  const leftToPay = useMemo(
    () => scheduledPayments(start > todayIso() ? start : todayIso(), end, freq, freq === 'weekly' ? payDay : null),
    [start, end, freq, payDay],
  )
  const shortfall = Math.max(0, targetCents - maxCents * leftToPay)
  const datesRead = auToIso(startText) !== null && auToIso(endText) !== null
  const invalid = kind === 'open'
    ? !name.trim() || maxCents < minCents
    : !name.trim() || targetCents <= 0 || !datesRead || end < start || maxCents < minCents

  async function save() {
    setBusy(true); setError('')
    try {
      const input = {
        name: name.trim(), icon, kind,
        target_cents: kind === 'open' ? null : targetCents,
        start_date: start,
        target_date: kind === 'open' ? null : end,
        frequency: freq, pay_day: freq === 'weekly' ? payDay : null,
        min_cents: minCents, max_cents: maxCents,
      }
      if (existing) await updateGoal(existing.id, input)
      else await createGoal(input)
      nav('/goals')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this goal.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen">
      <div className="appbar">
        <span className="wordmark">{existing ? 'Edit goal' : 'New goal'}</span>
        <button className="link muted" onClick={() => nav('/goals')}>Cancel</button>
      </div>

      {!existing && (
        <>
          <p className="page-sub">Start from one of these, or just fill it in yourself.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s.name}
                className="link"
                style={{ border: '1px solid var(--border)', borderRadius: 999, padding: '8px 14px' }}
                onClick={() => { setName(s.name); setIcon(s.icon); putEnd(addDays(start, s.days)) }}
              >
                {s.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div style={{ display: 'grid', gap: 14 }}>
        <label>
          <span className="goal-meta">Goal name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Holiday" maxLength={60} />
        </label>

        <div>
          <span className="goal-meta">Icon</span>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            {ICONS.map((i) => (
              <button
                key={i}
                onClick={() => setIcon(i)}
                className="goal-icon"
                style={icon === i ? { border: '1px solid var(--border-selected)', background: 'var(--card-selected)' } : undefined}
                aria-label={i}
              >
                <GoalGlyph name={i} />
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={`raise-chip${kind === 'target' ? ' on' : ''}`}
              style={kind === 'target' ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              onClick={() => setKind('target')}
            >
              A target and a date
            </button>
            <button
              className={`raise-chip${kind === 'open' ? ' on' : ''}`}
              style={kind === 'open' ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              onClick={() => setKind('open')}
            >
              Open-ended
            </button>
          </div>
          <p className="goal-meta" style={{ margin: '10px 0 0' }}>
            {kind === 'open'
              ? 'No target and no finish date. You put money away on your rhythm and look at the total whenever you want.'
              : 'A number to reach by a date. stash. aims each payment so an achievable goal lands on it.'}
          </p>
        </div>

        {kind === 'target' && (
        <label>
          <span className="goal-meta">Target amount (AUD)</span>
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <label style={{ flex: 1 }}>
            <span className="goal-meta">Start</span>
            <input
              inputMode="numeric"
              placeholder="dd/mm/yyyy"
              value={startText}
              onChange={(e) => {
                setStartText(e.target.value)
                const iso = auToIso(e.target.value)
                if (iso) setStart(iso)
              }}
            />
          </label>
          {kind === 'target' && <label style={{ flex: 1 }}>
            <span className="goal-meta">Finish</span>
            <input
              inputMode="numeric"
              placeholder="dd/mm/yyyy"
              value={endText}
              onChange={(e) => {
                setEndText(e.target.value)
                const iso = auToIso(e.target.value)
                if (iso) setEnd(iso)
              }}
            />
          </label>}
        </div>

        {kind === 'target' && <div style={{ display: 'flex', gap: 8 }}>
          {[30, 90, 180, 365].map((d) => (
            <button
              key={d}
              className="link"
              style={{ border: '1px solid var(--border)', borderRadius: 999, padding: '8px 12px' }}
              onClick={() => putEnd(addDays(start, d - 1))}
            >
              {d} days
            </button>
          ))}
        </div>}

        <div>
          <span className="goal-meta">Payment frequency</span>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            {(['daily', 'weekly'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFreq(f)}
                className="link"
                style={{
                  flex: 1, textAlign: 'center', padding: '12px', borderRadius: 12,
                  border: `1px solid ${freq === f ? 'var(--border-selected)' : 'var(--border)'}`,
                  background: freq === f ? 'var(--card-selected)' : 'transparent',
                  color: freq === f ? 'var(--text)' : 'var(--muted)',
                }}
              >
                {f === 'daily' ? 'Daily' : 'Weekly'}
              </button>
            ))}
          </div>
        </div>

        {freq === 'weekly' && (
          <label>
            <span className="goal-meta">Payment day</span>
            <select value={payDay} onChange={(e) => setPayDay(Number(e.target.value))}>
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        )}

        <div className="card">
          <p className="goal-meta" style={{ marginTop: 0 }}>
            {kind === 'open'
              ? <>Each payment is a random amount between your minimum and maximum. Expected average{' '}
                  <strong style={{ color: 'var(--text)' }}>{money(rangeMid)}</strong>.</>
              : <>{opportunities} payment{opportunities === 1 ? '' : 's'} between those dates. Expected average{' '}
                  <strong style={{ color: 'var(--text)' }}>{money(avg)}</strong>.</>}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <label style={{ flex: 1 }}>
              <span className="goal-meta">Minimum</span>
              <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={(rangeMin / 100).toFixed(2)} />
            </label>
            <label style={{ flex: 1 }}>
              <span className="goal-meta">Maximum</span>
              <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={(rangeMax / 100).toFixed(2)} />
            </label>
          </div>
          <button
            className="link"
            style={{ marginTop: 12 }}
            onClick={() => { setMin((rangeMin / 100).toFixed(2)); setMax((rangeMax / 100).toFixed(2)) }}
          >
            {kind === 'open' ? 'Use a starting range' : 'Use the recommended range'}
          </button>
          {kind === 'target' && <p className="goal-meta" style={{ marginBottom: 0 }}>
            That range averages {money(rangeMid)} a payment. stash. aims each payment at what is still needed, so
            an achievable goal lands on its target.
          </p>}
          {kind === 'target' && shortfall > 0 && (
            <p className="goal-warning" style={{ marginBottom: 0 }}>
              At {money(maxCents)} max a {freq === 'daily' ? 'day' : 'week'} you will reach{' '}
              {money(maxCents * leftToPay)} by {fmtDate(end)} - not {money(targetCents)}. Raise the maximum,
              add payments, or move the date.
            </p>
          )}
          {kind === 'target' && shortfall <= 0 && minCents * leftToPay > targetCents && (
            <p className="goal-warning" style={{ marginBottom: 0 }}>
              Even at {money(minCents)} a {freq === 'daily' ? 'day' : 'week'} you would pass {money(targetCents)} by{' '}
              {fmtDate(end)} - {money(minCents * leftToPay)} in all.
            </p>
          )}
        </div>

        {error && <p className="muted">{error}</p>}
        {(kind === 'target' ? !datesRead : auToIso(startText) === null) && (
          <p className="goal-meta">Dates go in as dd/mm/yyyy.</p>
        )}
        {invalid && (kind === 'open' || datesRead) && (
          <p className="goal-meta">{kind === 'open' ? 'Check the name and the range.' : 'Check the name, amount and dates.'}</p>
        )}

        <button className="btn" disabled={invalid || busy} onClick={() => void save()}>
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Create goal'}
        </button>

        {existing && (
          <>
            <button
              className="btn ghost"
              onClick={async () => {
                const next = existing.status === 'paused' ? 'active' : 'paused'
                await updateGoal(existing.id, { status: next })
                setExisting({ ...existing, status: next })
              }}
            >
              {existing.status === 'paused' ? 'Resume this goal' : 'Pause this goal'}
            </button>
            <button
              className="btn ghost"
              onClick={async () => {
                if (!window.confirm(`Delete ${existing.name}? Its confirmed payments go with it.`)) return
                await deleteGoal(existing.id)
                nav('/goals')
              }}
            >
              Delete goal
            </button>
          </>
        )}
      </div>
    </div>
  )
}
