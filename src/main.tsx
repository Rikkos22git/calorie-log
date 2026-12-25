import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { StoreProvider } from './lib/store'
import { loadAccount, saveAccount, type Account } from './lib/storage'
import { supabase, supabaseConfigured } from './lib/supabase'
import { AuthScreen } from './screens/AuthScreen'
import './styles.css'

// Read before supabase-js clears the address: a password-reset link lands here.
const arrivedFromResetLink = /type=recovery/.test(location.hash)
const linkError = /error_code=otp_expired/.test(location.hash) ? 'That link has expired. Request a new one below.' : null

function Root() {
  const [account, setAccount] = useState<Account | null>(loadAccount)
  const [recovering, setRecovering] = useState(arrivedFromResetLink)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const signIn = (a: Account) => {
    saveAccount(a)
    setAccount(a)
    setRecovering(false)
    if (!location.hash.startsWith('#/')) location.hash = '#/today'
  }

  const signOut = async () => {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
    saveAccount(null)
    setAccount(null)
  }

  if (!supabaseConfigured) {
    return (
      <div className="screen auth">
        <h1>Calorie Log can't start</h1>
        <p className="banner banner-error" role="alert">
          This build has no server address. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY and build again.
        </p>
      </div>
    )
  }
  if (recovering) return <AuthScreen initialMode="new-password" onSignedIn={signIn} />
  if (!account)
    return <AuthScreen onSignedIn={signIn} initialMode={linkError ? 'reset' : 'signin'} initialError={linkError} />
  return (
    <StoreProvider key={account.id} account={account} onSignOut={signOut} onSignedIn={signIn}>
      <App />
    </StoreProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

// Offline support for the Home Screen app (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
  navigator.storage?.persist?.().catch(() => {})
}
