import { useRef, useState } from 'react'
import { mergeImport, saveSettings } from '../lib/actions'
import { exportData, parseData } from '../lib/storage'
import { todayISO } from '../lib/dates'
import { useStore } from '../lib/store'
import { AuthScreen } from './AuthScreen'
import { Confirm, NumberField, numText, parseNum } from '../components/ui'
import type { StoreData } from '../lib/types'

const SYNC_TEXT = {
  idle: 'Waiting to sync',
  syncing: 'Syncing…',
  synced: 'Everything is synced',
  offline: "Offline. Changes are saved on this device and sync when you're back online.",
  'signed-out': 'Your sign-in has expired. Changes are safe on this device.',
  error: "Couldn't sync. It will try again automatically.",
}

export function SettingsScreen() {
  const { data, update, account, sync, syncNow, signOut, signedIn } = useStore()
  const t = data.settings
  const [form, setForm] = useState({
    kcal: numText(t.kcal),
    protein: numText(t.protein),
    carbs: numText(t.carbs),
    fat: numText(t.fat),
    waterMl: numText(t.waterMl),
    waterStepMl: numText(t.waterStepMl),
  })
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reauth, setReauth] = useState(false)
  const [importing, setImporting] = useState<{ data: StoreData; name: string } | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const saveTargets = () => {
    const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, parseNum(v)])) as Record<keyof typeof form, number | null>
    if (Object.values(values).some((v) => v == null || v < 0)) return setError('Every target must be a number of zero or more.')
    if (!values.waterStepMl) return setError('The water button needs an amount above zero.')
    setError(null)
    update((d) => saveSettings(d, { ...d.settings, ...(values as Record<keyof typeof form, number>) }))
    setNotice('Targets saved.')
  }

  const download = () => {
    const blob = new Blob([exportData(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `calorie-log-backup-${todayISO()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const pickFile = async (f: File | undefined) => {
    if (!f) return
    try {
      setImporting({ data: parseData(await f.text()), name: f.name })
      setError(null)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'That file is not a Calorie Log backup.' : err instanceof Error ? err.message : String(err))
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  if (reauth)
    return (
      <AuthScreen
        fixedEmail={account.email}
        onCancel={() => setReauth(false)}
        onSignedIn={(a) => {
          setReauth(false)
          if (a.id === account.id) {
            signedIn(a)
            void syncNow()
          } else setError('That is a different account. Sign out first to switch accounts.')
        }}
      />
    )

  const count = (d: StoreData) => d.entries.length + d.foods.length + d.weights.length + d.water.length + d.exercise.length

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Settings</h1>
      </header>
      {notice && (
        <p className="banner" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}

      <section className="card" aria-labelledby="targets-h">
        <header className="card-head">
          <h2 id="targets-h">Daily targets</h2>
        </header>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            saveTargets()
          }}
        >
          <div className="grid-2">
            <NumberField label="Energy" unit="kcal" value={form.kcal} onChange={set('kcal')} />
            <NumberField label="Protein" unit="g" value={form.protein} onChange={set('protein')} />
            <NumberField label="Carbs" unit="g" value={form.carbs} onChange={set('carbs')} />
            <NumberField label="Fat" unit="g" value={form.fat} onChange={set('fat')} />
            <NumberField label="Water" unit="ml" value={form.waterMl} onChange={set('waterMl')} />
            <NumberField label="Water button adds" unit="ml" value={form.waterStepMl} onChange={set('waterStepMl')} />
          </div>
          <button type="submit" className="btn btn-primary">
            Save targets
          </button>
        </form>
      </section>

      <section className="card" aria-labelledby="account-h">
        <header className="card-head">
          <h2 id="account-h">Account</h2>
        </header>
        <p className="setting-line">{account.email}</p>
        <p className="setting-line muted" role="status">
          {SYNC_TEXT[sync.state]}
          {sync.pending && sync.state !== 'syncing' ? ' Some changes are waiting to sync.' : ''}
        </p>
        <div className="row-actions">
          {sync.state === 'signed-out' ? (
            <button type="button" className="btn btn-primary" onClick={() => setReauth(true)}>
              Sign in again
            </button>
          ) : (
            <button type="button" className="btn" onClick={() => void syncNow()} disabled={sync.state === 'syncing'}>
              Sync now
            </button>
          )}
          <button type="button" className="btn" onClick={() => setConfirmSignOut(true)}>
            Sign out
          </button>
        </div>
      </section>

      <section className="card" aria-labelledby="backup-h">
        <header className="card-head">
          <h2 id="backup-h">Backup</h2>
        </header>
        <p className="setting-line muted">A backup file holds everything in your log. Importing one adds what's missing and never deletes anything.</p>
        <div className="row-actions">
          <button type="button" className="btn" onClick={download}>
            Export backup
          </button>
          <button type="button" className="btn" onClick={() => file.current?.click()}>
            Import backup
          </button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void pickFile(e.target.files?.[0])} />
        </div>
      </section>

      {importing && (
        <Confirm
          title="Import backup?"
          message={`${importing.name} has ${count(importing.data)} records. Missing ones are added and newer edits replace older ones. Nothing is deleted.`}
          action="Import"
          onCancel={() => setImporting(null)}
          onConfirm={() => {
            let result = { added: 0, updated: 0 }
            update((d) => {
              const r = mergeImport(d, importing.data)
              result = r
              return r.data
            })
            setImporting(null)
            setNotice(result.added || result.updated ? `Imported: ${result.added} added, ${result.updated} updated.` : 'Nothing new in that backup: everything was already here.')
          }}
        />
      )}
      {confirmSignOut && (
        <Confirm
          title="Sign out?"
          message={
            sync.pending
              ? 'Some changes haven’t synced yet. They stay on this device and sync when you sign in again here. Export a backup first if you’re unsure.'
              : 'Your log stays in your account. Sign in again to see it.'
          }
          action="Sign out"
          onCancel={() => setConfirmSignOut(false)}
          onConfirm={() => void signOut()}
        />
      )}
    </div>
  )
}
