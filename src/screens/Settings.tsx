import { useEffect, useState } from 'react'
import { deleteAllData, loadSettings, saveSettings, supabase, type Settings as S } from '../lib/api'
import { APP_VERSION } from '../lib/version'

export default function Settings() {
  const [s, setS] = useState<S | null>(null)
  const [saved, setSaved] = useState('')

  useEffect(() => { void loadSettings().then(setS).catch(() => setS(null)) }, [])

  async function patch(p: Partial<S>) {
    setS((prev) => (prev ? { ...prev, ...p } : prev))
    await saveSettings(p)
    setSaved('Saved')
    window.setTimeout(() => setSaved(''), 1200)
  }

  return (
    <div className="screen">
      <h1 className="page-title">Settings</h1>
      <p className="page-sub">{saved || 'Reminders, currency and your data.'}</p>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span>Payment reminders</span>
          <button
            className="link"
            onClick={() => void patch({ reminders_enabled: !(s?.reminders_enabled ?? true) })}
          >
            {s?.reminders_enabled ?? true ? 'On' : 'Off'}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span>Haptics</span>
          <button className="link" onClick={() => void patch({ haptics: !(s?.haptics ?? true) })}>
            {s?.haptics ?? true ? 'On' : 'Off'}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span>Reminder time</span>
          <input
            type="time"
            value={(s?.reminder_time ?? '19:00').slice(0, 5)}
            onChange={(e) => void patch({ reminder_time: e.target.value })}
            style={{ width: 120, padding: '8px 10px' }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <span>Currency</span>
          <span className="muted">{s?.currency ?? 'AUD'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Time zone</span>
          <span className="muted">{s?.timezone ?? 'Australia/Brisbane'}</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: 17, fontWeight: 600, margin: '0 0 8px' }}>About stash.</h2>
        <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.45 }}>
          stash. is blind savings. You pick a goal and a rhythm - daily or weekly - and a random
          amount moves out of sight toward it. You do not watch it grow. You find out the total on
          the date you set.
        </p>
        <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.45 }}>
          No budgets, no charts, no advice. It does not hold your money and it does not move it:
          you make every transfer yourself and confirm it here, and the total is the sum of what
          you confirmed, not a bank balance.
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
          The point of blind is simple: if you can see the number, you spend the number.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>
          Reminders only appear while the app is open. Your phone's own notifications need a push
          service, which stash. does not have.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          stash. does not hold or move money. Every transfer is one you made yourself, and every
          total is the sum of payments you confirmed - not a bank balance.
        </p>
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        <button className="btn ghost" onClick={() => void supabase.auth.signOut()}>Sign out</button>
        <button
          className="btn ghost"
          style={{ color: 'var(--muted)' }}
          onClick={async () => {
            if (!window.confirm('Delete every goal and every payment record? This cannot be undone.')) return
            if (!window.confirm('Really delete everything? Your confirmed payment history goes too.')) return
            await deleteAllData()
            window.location.hash = '#/'
          }}
        >
          Delete all my data
        </button>
      </div>
      <p className="version">v{APP_VERSION}</p>
    </div>
  )
}
