import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { StoreData } from './types'
import { loadData, loadSynced, saveData, saveSynced, type Account } from './storage'
import { confirmPush, emptySynced, mergePull, pendingChanges, pullSince, stamp, type Pulled, type Synced } from './sync'
import { supabase } from './supabase'

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'signed-out' | 'error'

interface StoreApi {
  account: Account
  data: StoreData
  /** Apply a pure transition; the result is saved on the device immediately and synced soon after. */
  update: (fn: (data: StoreData) => StoreData) => void
  /** False after the browser refused a save (storage full or blocked). */
  saved: boolean
  /** Why the saved data couldn't be loaded, if it couldn't. */
  loadProblem: string | null
  sync: { state: SyncState; lastSyncedAt: number | null; pending: boolean }
  /** Pushes and pulls now. Resolves true when everything on this device reached the server. */
  syncNow: () => Promise<boolean>
  /** Signs out on this device. The account's copy stays here for the next sign-in. */
  signOut: () => Promise<void>
  /** After signing in again (e.g. when the sign-in expired). */
  signedIn: (account: Account) => void
}

const StoreContext = createContext<StoreApi | null>(null)

const PERIOD_MS = 60_000
const AFTER_CHANGE_MS = 1_500

export function StoreProvider({
  account,
  onSignOut,
  onSignedIn,
  children,
}: {
  account: Account
  onSignOut: () => Promise<void>
  onSignedIn: (account: Account) => void
  children: ReactNode
}) {
  const [loaded] = useState(() => loadData(account.id))
  const [data, setData] = useState<StoreData>(loaded.data)
  const [saved, setSaved] = useState(loaded.writable)
  const ref = useRef(data)
  // Without a usable working copy, the old confirmed record would turn every missing record
  // into a delete. Start over instead: the next sync pulls everything and deletes nothing.
  const syncedRef = useRef<Synced>((!loaded.fresh && loadSynced<Synced>(account.id)) || emptySynced())
  const [syncState, setSyncState] = useState<SyncState>('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const running = useRef<Promise<boolean> | null>(null)
  const runSyncRef = useRef<() => Promise<boolean>>(async () => false)

  const schedule = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void runSyncRef.current(), ms)
  }, [])

  const commit = useCallback(
    (next: StoreData) => {
      if (next === ref.current) return
      ref.current = next
      setData(next)
      if (loaded.writable) setSaved(saveData(account.id, next))
      schedule(AFTER_CHANGE_MS)
    },
    [account.id, loaded.writable, schedule],
  )

  const update = useCallback((fn: (d: StoreData) => StoreData) => commit(stamp(ref.current, fn(ref.current))), [commit])

  const setSynced = (s: Synced) => {
    syncedRef.current = s
    saveSynced(account.id, s)
  }

  runSyncRef.current = () => {
    if (running.current) return running.current.then(() => runSyncRef.current())
    const run = (async (): Promise<boolean> => {
      if (!navigator.onLine) {
        setSyncState('offline')
        return false
      }
      const { data: auth } = await supabase.auth.getSession()
      if (!auth.session || auth.session.user.id !== account.id) {
        setSyncState('signed-out')
        return false
      }
      setSyncState('syncing')
      try {
        const payload = pendingChanges(ref.current, syncedRef.current)
        if (payload) {
          const { error } = await supabase.rpc('push_changes', { payload })
          if (error) throw error
          setSynced(confirmPush(syncedRef.current, payload))
        }
        const { data: pulled, error } = await supabase.rpc('pull_changes', { since: pullSince(syncedRef.current.cursor) })
        if (error) throw error
        const merged = mergePull(ref.current, syncedRef.current, pulled as Pulled)
        setSynced(merged.synced)
        if (JSON.stringify(merged.data) !== JSON.stringify(ref.current)) commit(merged.data)
        setLastSyncedAt(Date.now())
        const done = !pendingChanges(ref.current, syncedRef.current)
        setSyncState(done ? 'synced' : 'idle')
        if (!done) schedule(AFTER_CHANGE_MS)
        return done
      } catch (err) {
        console.error('Sync failed', err)
        setSyncState(navigator.onLine ? 'error' : 'offline')
        return false
      }
    })()
    running.current = run
    return run.finally(() => {
      running.current = null
    })
  }

  useEffect(() => {
    const now = () => void runSyncRef.current()
    const onVisible = () => document.visibilityState === 'visible' && now()
    const onOffline = () => setSyncState('offline')
    now()
    const every = setInterval(() => document.visibilityState === 'visible' && now(), PERIOD_MS)
    window.addEventListener('online', now)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') schedule(0)
      if (event === 'SIGNED_OUT') setSyncState('signed-out')
    })
    return () => {
      clearInterval(every)
      if (timer.current) clearTimeout(timer.current)
      window.removeEventListener('online', now)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      sub.subscription.unsubscribe()
    }
  }, [schedule])

  const syncNow = useCallback(() => runSyncRef.current(), [])
  const pending = useMemo(() => pendingChanges(data, syncedRef.current) != null, [data, syncState, lastSyncedAt])

  return (
    <StoreContext.Provider
      value={{
        account,
        data,
        update,
        saved,
        loadProblem: loaded.problem,
        sync: { state: syncState, lastSyncedAt, pending },
        syncNow,
        signOut: onSignOut,
        signedIn: onSignedIn,
      }}
    >
      {children}
    </StoreContext.Provider>
  )
}

export function useStore(): StoreApi {
  const api = useContext(StoreContext)
  if (!api) throw new Error('useStore must be used inside StoreProvider')
  return api
}
