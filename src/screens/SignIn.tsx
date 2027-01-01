import { useEffect, useState } from 'react'
import { supabase } from '../lib/api'
import { APP_VERSION } from '../lib/version'

type Mode = 'signin' | 'signup' | 'reset' | 'sent' | 'newpassword'

// Where Supabase sends people back to. The app is a hash router on GitHub
// Pages, so the recovery link lands on the same page and the client picks the
// session up from the URL.
function backTo() {
  return window.location.origin + window.location.pathname
}

export default function SignIn({ initialMode = 'signin', onDone }: { initialMode?: Mode; onDone?: () => void } = {}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  function reset(next: Mode) {
    setMode(next)
    setError('')
    setNotice('')
    setPassword('')
    setPassword2('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(error.message)
    }

    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Use at least 8 characters.')
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: backTo() },
        })
        if (error) setError(error.message)
        else if (!data.session) setMode('sent')
      }
    }

    if (mode === 'reset') {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: backTo() })
      if (error) setError(error.message)
      else setMode('sent')
    }

    if (mode === 'newpassword') {
      if (password.length < 8) {
        setError('Use at least 8 characters.')
      } else if (password !== password2) {
        setError('Those two do not match.')
      } else {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) setError(error.message)
        else {
          setNotice('Password set. You are signed in.')
          onDone?.()
          setMode('signin')
        }
      }
    }

    setBusy(false)
  }

  const title =
    mode === 'signup' ? 'Make an account'
      : mode === 'reset' ? 'Forgot your password?'
        : mode === 'newpassword' ? 'Set a new password'
          : mode === 'sent' ? 'Check your email'
            : 'Welcome back'

  const sub =
    mode === 'signup' ? 'Blind savings. Small amounts, out of sight.'
      : mode === 'reset' ? 'We will email you a link to set a new one.'
        : mode === 'newpassword' ? 'Pick something you will remember.'
          : mode === 'sent' ? `We sent a link to ${email || 'your email'}.`
            : 'Small amounts. Big surprises.'

  return (
    <form className="screen" onSubmit={submit}>
      <div className="appbar"><span className="wordmark">stash.</span></div>
      <h1 className="page-title">{title}</h1>
      <p className="page-sub">{sub}</p>

      {mode === 'sent' ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <button className="btn ghost" type="button" onClick={() => reset('signin')}>Back to sign in</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {mode !== 'newpassword' && (
            <input
              type="email" inputMode="email" autoComplete="email" placeholder="Email"
              value={email} onChange={(e) => setEmail(e.target.value)} required
            />
          )}
          {mode !== 'reset' && (
            <input
              type="password" placeholder="Password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} required
            />
          )}
          {mode === 'newpassword' && (
            <input
              type="password" placeholder="Password again" autoComplete="new-password"
              value={password2} onChange={(e) => setPassword2(e.target.value)} required
            />
          )}
          {error && <p className="muted" style={{ color: '#E8F1E9' }}>{error}</p>}
          {notice && <p className="muted">{notice}</p>}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Working…'
              : mode === 'signup' ? 'Create account'
                : mode === 'reset' ? 'Send the link'
                  : mode === 'newpassword' ? 'Set password'
                    : 'Sign in'}
          </button>

          {mode === 'signin' && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              <button className="link" type="button" onClick={() => reset('signup')}>Create an account</button>
              <button className="link muted" type="button" onClick={() => reset('reset')}>Forgot password</button>
            </div>
          )}
          {mode !== 'signin' && mode !== 'newpassword' && (
            <button className="link muted" type="button" onClick={() => reset('signin')}>Back to sign in</button>
          )}
        </div>
      )}

      <p className="version">v{APP_VERSION}</p>
    </form>
  )
}
