import { useEffect, useMemo, useState } from 'react'
import { listActivity, listGoals, streaks, type ActivityRow, type Goal } from '../lib/api'
import { CheckIcon } from '../components/icons'

const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })

export default function Activity() {
  const [rows, setRows] = useState<ActivityRow[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void Promise.all([listActivity(), listGoals()])
      .then(([r, g]) => { setRows(r); setGoals(g) })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your history.'))
      .finally(() => setLoading(false))
  }, [])

  const names = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals])
  const s = useMemo(() => streaks(rows), [rows])

  return (
    <div className="screen">
      <h1 className="page-title">Activity</h1>
      <p className="page-sub">Every payment, without the amounts.</p>

      {loading && <p className="empty">Loading…</p>}
      {error && <p className="muted center">{error}</p>}

      {!loading && rows.length === 0 && (
        <div className="empty">
          <p>Nothing to show yet.</p>
          <p className="muted">Your payment history appears here as you confirm transfers.</p>
        </div>
      )}

      {!loading && rows.length > 0 && (
        <>
          {(s.current > 0 || s.longest > 0) && (
            <div className="card" style={{ display: 'flex', gap: 24, marginBottom: 18 }}>
              <div>
                <div className="total-label">Current streak</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{s.current}</div>
              </div>
              <div>
                <div className="total-label">Longest</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{s.longest}</div>
              </div>
            </div>
          )}

          {rows.map((r) => {
            const g = names.get(r.goal_id)
            return (
              <div key={r.id} className="goal-card" style={{ cursor: 'default' }}>
                <span className="goal-icon" style={{ opacity: r.status === 'transferred' ? 1 : 0.45 }}>
                  {r.status === 'transferred' ? <CheckIcon size={18} /> : <span style={{ width: 8, height: 8, borderRadius: 4, background: 'currentColor' }} />}
                </span>
                <span className="goal-main">
                  <span className="goal-name">{g?.name ?? 'Goal'}</span>
                  <span className="goal-meta">
                    {fmt(r.period_start)} · {g?.frequency === 'weekly' ? 'Weekly' : 'Daily'}
                  </span>
                </span>
                <span className="goal-meta" style={{ color: r.status === 'transferred' ? 'var(--accent)' : 'var(--muted)' }}>
                  {r.status === 'transferred' ? 'Transferred' : r.status === 'missed' ? 'Missed' : 'Pending'}
                </span>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
