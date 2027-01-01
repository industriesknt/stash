import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { archiveGoal, listGoals, money, revealGoal, type Goal } from '../lib/api'
import { GoalGlyph } from '../components/icons'

type Reveal = {
  name: string
  target_cents: number | null
  saved_cents: number
  difference_cents: number | null
  payments_completed: number
  payments_missed: number
  duration_days: number
  reveal_date: string | null
}

export default function GoalReveal() {
  const { id } = useParams()
  const nav = useNavigate()
  const [goal, setGoal] = useState<Goal | null>(null)
  const [data, setData] = useState<Reveal | null>(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!id) return
    void listGoals().then((gs) => setGoal(gs.find((g) => g.id === id) ?? null))
    void revealGoal(id)
      .then((r) => {
        if (!r) { setError('This goal has not reached its reveal date.'); return }
        setData(r)
        window.setTimeout(() => { setShown(true); if (navigator.vibrate) navigator.vibrate(14) }, 120)
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not reveal this goal.'))
  }, [id])

  const isOpen = goal?.kind === 'open'
  const under = data && data.difference_cents != null ? data.difference_cents < 0 : false

  return (
    <div className="screen">
      <div className="appbar">
        <span className="wordmark">{goal?.name ?? 'Reveal'}</span>
        <button className="link muted" onClick={() => nav('/goals')}>Back</button>
      </div>

      {error && <p className="empty">{error === 'not revealed yet' ? 'This goal has not reached its reveal date yet.' : error}</p>}

      {data && (
        <div style={{ textAlign: 'center', paddingTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
            <span className="goal-icon" style={{ width: 64, height: 64, borderRadius: 20 }}>
              <GoalGlyph name={goal?.icon ?? 'target'} size={30} />
            </span>
          </div>
          <div className="total-label">You saved</div>
          <div
            className="total-amount"
            style={{
              fontSize: 52,
              opacity: shown ? 1 : 0,
              transform: shown ? 'translateY(0)' : 'translateY(8px)',
              transition: 'opacity 700ms ease, transform 700ms ease',
            }}
          >
            {money(data.saved_cents)}
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            from {data.payments_completed} confirmed transfer{data.payments_completed === 1 ? '' : 's'}
          </p>

          <div className="card" style={{ marginTop: 22, textAlign: 'left' }}>
            {!isOpen && <Row label="Your target" value={money(data.target_cents ?? 0)} />}
            <Row label="What you stashed" value={money(data.saved_cents)} />
            {!isOpen && data.difference_cents != null && (
              <Row label={under ? 'Under target' : 'Over target'} value={money(Math.abs(data.difference_cents))} />
            )}
            <Row label="Payments completed" value={String(data.payments_completed)} />
            <Row label="Payments missed" value={String(data.payments_missed)} />
            <Row
              label={isOpen ? 'Days running' : 'Goal length'}
              value={`${data.duration_days} day${data.duration_days === 1 ? '' : 's'}`}
              last
            />
          </div>

          {isOpen && (
            <p className="muted" style={{ fontSize: 13, marginTop: 18, textAlign: 'left' }}>
              No target on this one. This is everything you have put away in it so far.
            </p>
          )}
          {!isOpen && <p className="muted" style={{ fontSize: 13, marginTop: 18, textAlign: 'left' }}>
            {under
              ? 'Random amounts do not always land on the number. This is where yours landed - the money is real and it is yours.'
              : 'Random amounts do not always land on the number. This is where yours landed, and it came in above your target.'}
          </p>}
          <p className="muted" style={{ fontSize: 12, marginTop: 10, textAlign: 'left' }}>
            This total is the sum of the transfers you confirmed in stash., not a bank balance and not verified against your account.
          </p>

          <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
            {isOpen && (
              <button
                className="btn"
                onClick={async () => { if (goal) { await archiveGoal(goal.id); nav('/goals') } }}
              >
                Close this goal
              </button>
            )}
            <Link
              to={`/goals/new?from=${goal?.id ?? ''}`}
              className={isOpen ? 'btn ghost' : 'btn'}
              style={{ display: 'block', textDecoration: 'none', color: isOpen ? 'var(--text)' : undefined }}
            >
              Start another like this
            </Link>
            {!isOpen && (
              <button
                className="btn ghost"
                onClick={async () => { if (goal) { await archiveGoal(goal.id); nav('/goals') } }}
              >
                Archive this goal
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '11px 0', borderBottom: last ? 'none' : '1px solid var(--border)',
    }}>
      <span className="muted" style={{ fontSize: 14 }}>{label}</span>
      <span style={{ fontSize: 15, fontWeight: 550 }}>{value}</span>
    </div>
  )
}
