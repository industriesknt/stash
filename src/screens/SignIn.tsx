import { useState } from 'react'
import { supabase } from '../lib/api'
import { APP_VERSION } from '../lib/version'

export default function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <form className="screen" onSubmit={submit}>
      <div className="appbar"><span className="wordmark">stash.</span></div>
      <h1 className="page-title">Welcome back</h1>
      <p className="page-sub">Small amounts. Big surprises.</p>
      <div style={{ display: 'grid', gap: 12 }}>
        <input type="email" inputMode="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="muted" style={{ color: '#E8F1E9' }}>{error}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </div>
      <p className="version">v{APP_VERSION}</p>
    </form>
  )
}
