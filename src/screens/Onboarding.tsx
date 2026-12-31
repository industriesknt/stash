import { useState } from 'react'
import { saveSettings } from '../lib/api'
import { APP_VERSION } from '../lib/version'

const STEPS = [
  {
    title: 'Set a savings goal',
    body: 'A target, a finish date, and how often you want to pay in. stash. works out a sensible random range from those three things.',
  },
  {
    title: 'Transfer a random amount',
    body: 'Every day or every week, stash. hands you one random amount. You move that money yourself, from your banking app, into your savings.',
  },
  {
    title: 'Discover it on the day',
    body: 'stash. never shows you a running total. On your reveal date you find out what the random amounts added up to.',
  },
]

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)

  async function finish() {
    setBusy(true)
    try { await saveSettings({ onboarded: true }) } catch { /* the flag is a convenience, not a gate */ }
    setBusy(false)
    onDone()
  }

  const last = step === STEPS.length - 1

  return (
    <div className="screen" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <div className="appbar"><span className="wordmark">stash.</span></div>

      <div style={{ flex: 1 }}>
        <div className="total-label">Step {step + 1} of {STEPS.length}</div>
        <h1 className="page-title" style={{ marginTop: 10 }}>{STEPS[step].title}</h1>
        <p className="page-sub" style={{ fontSize: 15, lineHeight: 1.55 }}>{STEPS[step].body}</p>

        {last && (
          <div className="card" style={{ marginTop: 10 }}>
            <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>
              stash. does not hold or move money. Every transfer is one you make yourself and confirm here.
              Totals are the sum of what you confirmed, not a bank balance.
              Random amounts mean the target is an expected outcome, not a guarantee - you can finish above or below it.
              A separate savings account you do not check often is the easiest way to keep the surprise.
            </p>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gap: 10, paddingBottom: 12 }}>
        {step > 0 && (
          <button className="btn ghost" onClick={() => setStep(step - 1)}>Back</button>
        )}
        <button
          className="btn"
          disabled={busy}
          onClick={() => (last ? void finish() : setStep(step + 1))}
        >
          {last ? 'Create my first goal' : 'Next'}
        </button>
        {!last && <button className="link muted center" onClick={() => void finish()}>Skip</button>}
      </div>
      <p className="version">v{APP_VERSION}</p>
    </div>
  )
}
