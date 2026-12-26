/**
 * Offline-first sync. The device's working copy (storage.ts) is the truth for the UI and is
 * saved instantly. Next to it we keep `Synced`: each record as the server last confirmed it.
 * - Push: every record that differs from `Synced` (or disappeared) goes to `push_changes`.
 * - Pull: `pull_changes` returns what reached the server since the cursor. A record nobody
 *   changed here is replaced; one changed here too keeps whichever `updatedAt` is newer.
 * Every kind of record is flat, so one generic diff/merge serves them all.
 */
import { KINDS, type Kind, type Settings, type StoreData } from './types'
import { NORM, normSettings, type Rec } from './records'
import { DEFAULT_SETTINGS } from './storage'

type ById = Record<string, Rec>

export interface Synced {
  /** Server time of the last pull. */
  cursor: string
  settings: Settings | null
  records: Record<Kind, ById>
}

const emptyRecords = (): Record<Kind, ById> => ({ foods: {}, entries: {}, water: {}, exercise: {}, weights: {} })

export const emptySynced = (): Synced => ({ cursor: '1970-01-01T00:00:00Z', settings: null, records: emptyRecords() })

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const norm = (kind: Kind, x: object): Rec => NORM[kind](x as Record<string, unknown>)
const byId = (kind: Kind, xs: readonly Rec[]): ById => Object.fromEntries(xs.map((x) => [x.id, norm(kind, x)]))
const settingsOf = (s: Settings) => normSettings(s, DEFAULT_SETTINGS)

/**
 * An edit's time: now, but always later than the version it was made from. A device whose clock
 * runs behind would otherwise stamp an edit older than what it just pulled, and lose it to that.
 */
const after = (now: number, prev: number | undefined) => Math.max(now, (prev ?? 0) + 1)

/** Marks every record the change touched with the current time, so sync can keep the newest. */
export function stamp(prev: StoreData, next: StoreData, now = Date.now()): StoreData {
  if (prev === next) return next
  function list<T extends Rec>(a: T[], b: T[]): T[] {
    if (a === b) return b
    const before = new Map(a.map((x) => [x.id, x]))
    return b.map((x) => {
      const old = before.get(x.id)
      if (old === x) return x
      if (!old) return x.updatedAt ? x : { ...x, updatedAt: now }
      return same({ ...old, updatedAt: 0 }, { ...x, updatedAt: 0 }) ? x : { ...x, updatedAt: after(now, old.updatedAt) }
    })
  }
  const settings =
    next.settings !== prev.settings && !same({ ...prev.settings, updatedAt: 0 }, { ...next.settings, updatedAt: 0 })
      ? { ...next.settings, updatedAt: after(now, prev.settings.updatedAt) }
      : next.settings
  const out = { ...next, settings }
  for (const kind of KINDS) (out[kind] as Rec[]) = list(prev[kind] as Rec[], next[kind] as Rec[])
  return out
}

export type Payload = { settings?: Settings; deletes: { kind: Kind; id: string; updatedAt: number }[] } & Record<Kind, Rec[]>

/** What this device has that the server hasn't confirmed yet. */
export function pendingChanges(data: StoreData, synced: Synced, now = Date.now()): Payload | null {
  const p: Payload = { foods: [], entries: [], water: [], exercise: [], weights: [], deletes: [] }
  const settings = settingsOf(data.settings)
  // Untouched placeholder targets (updatedAt 0) are never pushed: they'd only lose to real ones.
  if ((settings.updatedAt ?? 0) > 0 && !same(settings, synced.settings)) p.settings = settings
  let empty = !p.settings
  for (const kind of KINDS) {
    const local = byId(kind, data[kind] as Rec[])
    const remote = synced.records[kind]
    for (const [id, x] of Object.entries(local)) if (!same(x, remote[id])) p[kind].push(x)
    for (const id of Object.keys(remote)) if (!(id in local)) p.deletes.push({ kind, id, updatedAt: after(now, remote[id].updatedAt) })
    if (p[kind].length) empty = false
  }
  return empty && !p.deletes.length ? null : p
}

/** The server accepted `p`: those records are now confirmed. */
export function confirmPush(synced: Synced, p: Payload): Synced {
  const records = emptyRecords()
  for (const kind of KINDS) {
    records[kind] = { ...synced.records[kind] }
    for (const x of p[kind]) records[kind][x.id] = x
  }
  for (const d of p.deletes) delete records[d.kind][d.id]
  return { ...synced, settings: p.settings ?? synced.settings, records }
}

export type Pulled = { now: string; settings: Settings | null } & Record<Kind, (Rec & { deleted: boolean })[]>

/** Folds what the server sent into the working copy and the confirmed record. */
export function mergePull(data: StoreData, synced: Synced, pulled: Pulled): { data: StoreData; synced: Synced } {
  const next: Synced = { cursor: pulled.now, settings: synced.settings, records: emptyRecords() }
  const out = { ...data }

  for (const kind of KINDS) {
    const confirmed = { ...synced.records[kind] }
    const local = byId(kind, data[kind] as Rec[])
    const merged = { ...local }
    for (const r of pulled[kind] ?? []) {
      const mine = local[r.id]
      const changedHere = !same(mine, confirmed[r.id])
      if (r.deleted) delete confirmed[r.id]
      else confirmed[r.id] = norm(kind, r)
      // A record deleted here (mine missing but confirmed) keeps the deletion: it is pushed next.
      const remoteWins = !changedHere || (mine != null && (r.updatedAt ?? 0) > (mine.updatedAt ?? 0))
      if (!remoteWins) continue
      if (r.deleted) delete merged[r.id]
      else merged[r.id] = norm(kind, r)
    }
    next.records[kind] = confirmed

    // Rebuild, keeping the working copy's order and objects where nothing changed.
    const list: Rec[] = []
    const seen = new Set<string>()
    for (const x of data[kind] as Rec[]) {
      const m = merged[x.id]
      if (!m) continue
      seen.add(x.id)
      list.push(same(norm(kind, x), m) ? x : m)
    }
    for (const [id, m] of Object.entries(merged)) if (!seen.has(id)) list.push(m)
    ;(out[kind] as Rec[]) = list
  }

  if (pulled.settings) {
    const remote = settingsOf(pulled.settings)
    const changedHere = (data.settings.updatedAt ?? 0) > 0 && !same(settingsOf(data.settings), synced.settings)
    next.settings = remote
    if (!changedHere || (remote.updatedAt ?? 0) > (data.settings.updatedAt ?? 0)) out.settings = remote
  }
  return { data: out, synced: next }
}

/** The pull overlaps the last one a little, in case a slow write committed late. Merging twice is harmless. */
export function pullSince(cursor: string): string {
  return new Date(Math.max(0, Date.parse(cursor) - 2 * 60_000)).toISOString()
}
