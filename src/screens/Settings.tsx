import { useEffect, useState } from 'react'
import { loadSettings, saveSettings, supabase, type Settings as S } from '../lib/api'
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Currency</span>
          <span className="muted">{s?.currency ?? 'AUD'}</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          stash. does not hold or move money. Every transfer is one you made yourself, and every
          total is the sum of payments you confirmed - not a bank balance.
        </p>
      </div>

      <button className="btn ghost" onClick={() => void supabase.auth.signOut()}>Sign out</button>
      <p className="version">v{APP_VERSION}</p>
    </div>
  )
}
