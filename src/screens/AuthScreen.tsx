import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/storage'
import { Icon } from '../components/ui'

type Mode = 'signin' | 'signup' | 'reset' | 'new-password'

const MIN_PASSWORD = 8

function friendly(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login')) return "That email and password don't match. Check them, or reset your password."
  if (m.includes('already registered') || m.includes('already been registered')) return 'There is already an account with this email. Sign in instead.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many tries for now. Wait a few minutes and try again.'
  if (m.includes('fetch') || m.includes('network')) return "Couldn't reach the server. Check your connection and try again."
  if (m.includes('password')) return message
  return 'Something went wrong. Try again in a moment.'
}

/**
 * Sign in, create an account, or reset the password. Email and password only: magic links
 * would open in Safari, whose storage is separate from the Home Screen app.
 */
export function AuthScreen({
  initialMode = 'signin',
  fixedEmail,
  initialError = null,
  onSignedIn,
  onCancel,
}: {
  initialMode?: Mode
  /** Re-signing in to the account already on this device. */
  fixedEmail?: string
  initialError?: string | null
  onSignedIn: (account: Account) => void
  onCancel?: () => void
}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState(fixedEmail ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(initialError)
  const [notice, setNotice] = useState<string | null>(null)

  const switchTo = (next: Mode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    const address = email.trim()
    if (mode !== 'new-password' && !/^\S+@\S+\.\S+$/.test(address)) return setError('Enter your email address.')
    if (mode !== 'reset' && password.length < (mode === 'signin' ? 1 : MIN_PASSWORD))
      return setError(mode === 'signin' ? 'Enter your password.' : `Choose a password of at least ${MIN_PASSWORD} characters.`)
    if (!navigator.onLine) return setError("You're offline. Connect to the internet to sign in.")
    setBusy(true)
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: location.origin + location.pathname })
        if (error) throw error
        setNotice(`If there's an account for ${address}, a reset link is on its way. Open it, choose a new password, then sign in here.`)
        return
      }
      const result =
        mode === 'signup'
          ? await supabase.auth.signUp({ email: address, password })
          : mode === 'new-password'
            ? await supabase.auth.updateUser({ password })
            : await supabase.auth.signInWithPassword({ email: address, password })
      if (result.error) throw result.error
      const user = result.data.user
      if (!user) throw new Error('No account returned')
      if (mode === 'signup' && !('session' in result.data && result.data.session)) {
        setNotice('Account created. Check your email to confirm it, then sign in.')
        return switchTo('signin')
      }
      onSignedIn({ id: user.id, email: user.email ?? address })
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : String(err)))
    } finally {
      setBusy(false)
    }
  }

  const title = { signin: 'Sign in', signup: 'Create account', reset: 'Reset password', 'new-password': 'Choose a new password' }[mode]
  const action = { signin: 'Sign in', signup: 'Create account', reset: 'Send reset link', 'new-password': 'Save password' }[mode]

  return (
    <div className="screen auth">
      <header className="screen-head">
        <p className="auth-brand">
          <Icon name="foods" size={20} /> Calorie Log
        </p>
        <h1>{title}</h1>
        {mode === 'signup' && <p className="screen-sub">Your log is saved to your account, so it's safe and on every device you sign in on.</p>}
        {mode === 'new-password' && <p className="screen-sub">For {email || 'your account'}.</p>}
      </header>


      <form className="auth-form" onSubmit={submit} noValidate>
        {mode !== 'new-password' && (
          <label className="field">
            <span className="field-label">Email</span>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              readOnly={!!fixedEmail}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {mode !== 'reset' && (
          <label className="field">
            <span className="field-label">{mode === 'signin' ? 'Password' : 'New password'}</span>
            <input
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="banner" role="status">
            {notice}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'One moment…' : action}
        </button>
      </form>

      <div className="auth-links">
        {mode === 'signin' && !fixedEmail && (
          <button type="button" className="btn-text btn-text-strong" onClick={() => switchTo('signup')}>
            New here? Create an account
          </button>
        )}
        {mode === 'signup' && (
          <button type="button" className="btn-text btn-text-strong" onClick={() => switchTo('signin')}>
            Already have an account? Sign in
          </button>
        )}
        {mode === 'signin' && (
          <button type="button" className="btn-text" onClick={() => switchTo('reset')}>
            Forgot password?
          </button>
        )}
        {mode === 'reset' && (
          <button type="button" className="btn-text btn-text-strong" onClick={() => switchTo('signin')}>
            Back to sign in
          </button>
        )}
        {onCancel && (
          <button type="button" className="btn-text" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}
