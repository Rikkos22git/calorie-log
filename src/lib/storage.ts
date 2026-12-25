/**
 * The only app module that reads or writes localStorage (supabase-js keeps its own sign-in
 * token there too). Each account has its own working copy on the device, plus sync's record
 * of what the server last confirmed.
 */
import type { Settings, StoreData } from './types'
import { cleanList, normSettings } from './records'

const ACCOUNT_KEY = 'calorie-log:account'
const dataKey = (userId: string) => `calorie-log:v1:${userId}`
const syncKey = (userId: string) => `calorie-log:v1:${userId}:synced`

/** Placeholder targets until the user sets their own (updatedAt 0 = never set, never pushed). */
export const DEFAULT_SETTINGS: Settings = { kcal: 2000, protein: 120, carbs: 220, fat: 70, waterMl: 2000, waterStepMl: 250, updatedAt: 0 }

export function emptyData(): StoreData {
  return { version: 1, settings: { ...DEFAULT_SETTINGS }, foods: [], entries: [], water: [], exercise: [], weights: [] }
}

/** Parses stored data or a backup file. Throws a readable message when it isn't ours. */
export function parseData(text: string): StoreData {
  const parsed = JSON.parse(text) as Partial<StoreData> | null
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
    throw new Error('This file is not a Calorie Log backup.')
  }
  return {
    version: 1,
    settings: normSettings(parsed.settings ?? {}, DEFAULT_SETTINGS),
    foods: cleanList('foods', parsed.foods),
    entries: cleanList('entries', parsed.entries),
    water: cleanList('water', parsed.water),
    exercise: cleanList('exercise', parsed.exercise),
    weights: cleanList('weights', parsed.weights),
  }
}

export function exportData(data: StoreData): string {
  return JSON.stringify(data, null, 2)
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch (err) {
    console.error('Could not save', key, err)
    return false
  }
}

export interface Loaded {
  data: StoreData
  /** Why the saved data couldn't be used, if it couldn't. */
  problem: string | null
  /** False when saving could overwrite data that couldn't be set aside. */
  writable: boolean
  /** True when there was no usable working copy, so sync must start over (pull everything, delete nothing). */
  fresh: boolean
}

export function loadData(userId: string): Loaded {
  const key = dataKey(userId)
  let raw: string | null
  try {
    raw = localStorage.getItem(key)
  } catch (err) {
    console.error('Could not read saved data', err)
    return {
      data: emptyData(),
      problem: "Your saved log couldn't be opened, so changes won't be saved for now. Reload the page to try again.",
      writable: false,
      fresh: true,
    }
  }
  if (!raw) return { data: emptyData(), problem: null, writable: true, fresh: true }
  try {
    return { data: parseData(raw), problem: null, writable: true, fresh: false }
  } catch (err) {
    console.error('Saved data is unreadable', err)
    const aside = `${key}:unreadable:${new Date().toISOString()}`
    if (write(aside, raw)) {
      return {
        data: emptyData(),
        problem: `The log saved on this device couldn't be read. It was set aside (as ${aside}); what's in your account will sync back.`,
        writable: true,
        fresh: true,
      }
    }
    return {
      data: emptyData(),
      problem: "The log saved on this device couldn't be read, and there was no room to set it aside, so changes won't be saved. Don't clear this site's data.",
      writable: false,
      fresh: true,
    }
  }
}

/** Returns false when the browser refused to save (storage full or blocked). */
export function saveData(userId: string, data: StoreData): boolean {
  return write(dataKey(userId), JSON.stringify(data))
}

/** Sync's record of what the server last confirmed (see sync.ts). */
export function loadSynced<T>(userId: string): T | null {
  const raw = read(syncKey(userId))
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function saveSynced(userId: string, value: unknown): boolean {
  return write(syncKey(userId), JSON.stringify(value))
}

export interface Account {
  id: string
  email: string
}

/** The account whose data this device shows. Kept while offline, even when the sign-in token has expired. */
export function loadAccount(): Account | null {
  const raw = read(ACCOUNT_KEY)
  if (!raw) return null
  try {
    const a = JSON.parse(raw) as Account
    return typeof a?.id === 'string' ? a : null
  } catch {
    return null
  }
}

export function saveAccount(account: Account | null): void {
  if (account) write(ACCOUNT_KEY, JSON.stringify(account))
  else {
    try {
      localStorage.removeItem(ACCOUNT_KEY)
    } catch {
      /* nothing to do */
    }
  }
}
