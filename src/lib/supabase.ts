/**
 * The Supabase client. The URL and publishable key are public by design; the data is
 * protected by Row Level Security (supabase/migrations). Never put the secret or
 * service_role key, or the database password, in client code.
 */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Password-reset links open in Safari, whose storage is separate from the Home Screen
    // app; the implicit flow needs nothing stored beforehand, PKCE would.
    flowType: 'implicit',
    detectSessionInUrl: true,
  },
})
