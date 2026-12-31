import { useEffect, useState } from 'react'
import { listGoals, money, type Goal } from '../lib/api'
import { GoalGlyph } from '../components/icons'

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void listGoals()
      .then(setGoals)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load goals.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="screen">
      <h1 className="page-title">Goals</h1>
      <p className="page-sub">What you are saving towards.</p>
      {loading && <p className="empty">Loading…</p>}
      {error && <p className="muted center">{error}</p>}
      {!loading && goals.length === 0 && (
        <div className="empty">
          <p>No goals yet.</p>
          <p className="muted">Creating goals lands in the next build.</p>
        </div>
      )}
      {goals.map((g) => (
        <div key={g.id} className="goal-card" style={{ display: 'block' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <span className="goal-icon"><GoalGlyph name={g.icon} /></span>
            <div style={{ flex: 1 }}>
              <div className="goal-name">{g.name}</div>
              <div className="goal-meta">{g.frequency === 'daily' ? 'Daily payment' : `Weekly payment · ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][g.pay_day ?? 5]}`} · {g.status}</div>
            </div>
            <div className="goal-amount">{money(g.target_cents)}</div>
          </div>
          <div className="goal-meta">
            Target {money(g.target_cents)} · {fmt(g.start_date)} to {fmt(g.target_date)} · reveal {fmt(g.reveal_date)}
          </div>
        </div>
      ))}
    </div>
  )
}
