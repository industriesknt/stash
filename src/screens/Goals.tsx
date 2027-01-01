import { useEffect, useState } from 'react'
import { listGoals, money, streakCount, type Goal } from '../lib/api'
import { GoalGlyph, PlusIcon } from '../components/icons'
import { Link, useNavigate } from 'react-router-dom'

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Goals() {
  const nav = useNavigate()
  const [goals, setGoals] = useState<Goal[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [streak, setStreak] = useState(0)

  useEffect(() => {
    void Promise.all([listGoals(), streakCount()])
      .then(([gs, st]) => { setGoals(gs); setStreak(st) })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load goals.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="screen">
      <div className="appbar">
        <span className="wordmark">Goals</span>
        <Link to="/goals/new" className="tab active" aria-label="New goal" style={{ display: 'block' }}>
          <PlusIcon />
        </Link>
      </div>
      <p className="page-sub">What you are saving towards.</p>
      {streak > 0 && <div className="streak" style={{ marginTop: -6, marginBottom: 12 }}>{streak} in a row</div>}
      {loading && <p className="empty">Loading…</p>}
      {error && <p className="muted center">{error}</p>}
      {!loading && goals.length === 0 && (
        <div className="empty">
          <p>No goals yet.</p>
          <Link to="/goals/new" className="btn" style={{ display: 'block', marginTop: 16 }}>Create your first goal</Link>
        </div>
      )}
      {goals.map((g) => (
        <div key={g.id} className="goal-card" onClick={() => nav(`/goals/${g.id}`)} style={{ display: 'block', textDecoration: 'none', color: 'inherit', cursor: 'pointer' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
            <span className="goal-icon"><GoalGlyph name={g.icon} /></span>
            <div style={{ flex: 1 }}>
              <div className="goal-name">{g.name}</div>
              <div className="goal-meta">{g.frequency === 'daily' ? 'Daily payment' : `Weekly payment · ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][g.pay_day ?? 5]}`} · {g.status}</div>
            </div>
            <div className="goal-amount">{g.kind === 'open' ? 'Open' : money(g.target_cents ?? 0)}</div>
          </div>
          <div className="goal-meta">
            {g.kind === 'open'
              ? `No target · ${fmt(g.start_date)} onwards · look whenever you like`
              : `Target ${money(g.target_cents ?? 0)} · ${fmt(g.start_date)} to ${fmt(g.target_date ?? '')} · reveal ${fmt(g.reveal_date ?? '')}`}
          </div>
          {(g.kind === 'open' || new Date((g.reveal_date ?? '') + 'T23:59:59') <= new Date()) && (
            <Link
              to={`/goals/${g.id}/reveal`}
              className="link"
              style={{ display: 'inline-block', marginTop: 10 }}
              onClick={(e) => e.stopPropagation()}
            >
              {g.kind === 'open' ? 'See your total' : 'Reveal your total'}
            </Link>
          )}
        </div>
      ))}
      {!loading && goals.length > 0 && (
        <Link to="/goals/new" className="btn ghost" style={{ display: 'block', marginTop: 14, marginBottom: 14, textDecoration: 'none', color: 'var(--text)' }}>New goal</Link>
      )}
      <Link to="/goals/estimate" className="card" style={{ display: 'block', textDecoration: 'none', color: 'inherit', marginTop: 14, padding: '11px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="goal-name" style={{ fontSize: 14, lineHeight: 1.2 }}>How much could I save?</div>
            <div className="goal-meta" style={{ fontSize: 11.5, lineHeight: 1.25, marginTop: 1 }}>See what your spare money adds up to.</div>
          </div>
          <span className="goal-amount">→</span>
        </div>
      </Link>

    </div>
  )
}
