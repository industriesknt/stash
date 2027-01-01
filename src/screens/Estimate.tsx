import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { money } from '../lib/api'

// A projection, not a look at anyone's real total. It uses the shape of stash's
// draws (a random amount each payment) rather than any stored figure: the middle
// is what the payments add up to on average, and the range widens with fewer
// payments and tightens with more, because random draws average out.
const HORIZONS = [
  { label: '3 months', weeks: 13 },
  { label: '6 months', weeks: 26 },
  { label: '1 year', weeks: 52 },
]

function parseMoneyInput(value: string): number | null {
  const cleaned = value.replace(/[^0-9.]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100)
}

export default function Estimate() {
  const [leftover, setLeftover] = useState('')
  const [share, setShare] = useState(50)
  const [horizon, setHorizon] = useState(1)

  const leftoverCents = parseMoneyInput(leftover)
  const weeklyCents = leftoverCents ? Math.round((leftoverCents * share) / 100) : 0
  const weeks = HORIZONS[horizon].weeks

  const projection = useMemo(() => {
    if (!weeklyCents || weeks <= 0) return null
    const expected = weeklyCents * weeks
    // Each payment lands somewhere around the weekly amount; over a run of them
    // the spread of the total is that spread divided by the square root of the
    // number of payments. 0.29 is the spread of an even draw between half and
    // one and a half times the average.
    const spread = 0.29 * weeklyCents * Math.sqrt(weeks)
    return {
      expected,
      low: Math.max(0, Math.round(expected - 1.5 * spread)),
      high: Math.round(expected + 1.5 * spread),
    }
  }, [weeklyCents, weeks])

  return (
    <div className="screen">
      <div className="appbar">
        <span className="wordmark">Could I save?</span>
        <Link to="/goals" className="link muted">Done</Link>
      </div>
      <p className="page-sub">A rough idea of what a rhythm would add up to. Nothing here touches your real total.</p>

      <div className="card" style={{ marginBottom: 14 }}>
        <label className="raise-label">Left over each week</label>
        <input
          className="raise-input"
          inputMode="decimal"
          placeholder="0.00"
          value={leftover}
          onChange={(e) => setLeftover(e.target.value)}
        />
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <label className="raise-label">How much of it goes to stash</label>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, margin: '6px 0 10px' }}>
          <span style={{ fontSize: 26, fontWeight: 600, color: 'var(--amount)' }}>{share}%</span>
          {weeklyCents > 0 && <span className="muted" style={{ fontSize: 14 }}>{money(weeklyCents)} a week</span>}
        </div>
        <input
          type="range"
          min={5}
          max={100}
          step={5}
          value={share}
          onChange={(e) => setShare(Number(e.target.value))}
          style={{ width: '100%' }}
          aria-label="How much of your leftover goes to stash"
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <span className="muted" style={{ fontSize: 12 }}>5%</span>
          <span className="muted" style={{ fontSize: 12 }}>All of it</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <label className="raise-label">Over</label>
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          {HORIZONS.map((h, i) => (
            <button
              key={h.label}
              className={`raise-chip${i === horizon ? ' on' : ''}`}
              style={i === horizon ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              onClick={() => setHorizon(i)}
            >
              {h.label}
            </button>
          ))}
        </div>
      </div>

      {projection ? (
        <div className="card">
          <div className="total-label">About</div>
          <div className="total-amount" style={{ fontSize: 40 }}>{money(projection.expected)}</div>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.45 }}>
            in {HORIZONS[horizon].label}, if you put {money(weeklyCents)} away a week.
          </p>
          <p className="muted" style={{ margin: '12px 0 0', fontSize: 13, lineHeight: 1.45 }}>
            Each payment is a random amount, so it could land between {money(projection.low)} and{' '}
            {money(projection.high)}. The random amounts average out - the longer you go, the tighter that range gets.
          </p>
        </div>
      ) : (
        <p className="muted center" style={{ fontSize: 14 }}>Put in what you have left over to see a number.</p>
      )}
    </div>
  )
}
