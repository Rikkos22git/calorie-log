/**
 * Normal forms for every synced record: fixed key order, explicit nulls, safe defaults.
 * Used when reading stored data or backups (so a bad field can't break a screen) and by sync
 * (so JSON text compares reliably).
 */
import { type Entry, type Exercise, type Food, type Kind, type Meal, type Settings, type StoreData, type Water, type Weight } from './types'

export type Rec = { id: string; updatedAt?: number }
type Loose = Record<string, unknown>

const str = (x: unknown, fallback = '') => (typeof x === 'string' ? x : fallback)
const num = (x: unknown, fallback = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : fallback)
const numOrNull = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const strOrNull = (x: unknown) => (typeof x === 'string' && x !== '' ? x : null)
const MEAL_IDS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks']

/** A real calendar day as YYYY-MM-DD (2026-13-45 is refused: the server would reject it and stall sync). */
export function isDay(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const [y, m, d] = x.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d)) // rolls 30 Feb over to March, so the parts no longer match
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

export const NORM: { [K in Kind]: (x: Loose) => StoreData[K][number] } = {
  foods: (x): Food => ({
    id: str(x.id),
    name: str(x.name),
    kcal: num(x.kcal),
    protein: num(x.protein),
    carbs: num(x.carbs),
    fat: num(x.fat),
    servingName: numOrNull(x.servingGrams) == null ? null : strOrNull(x.servingName),
    servingGrams: strOrNull(x.servingName) == null ? null : numOrNull(x.servingGrams),
    updatedAt: num(x.updatedAt),
  }),
  entries: (x): Entry => ({
    id: str(x.id),
    day: str(x.day),
    meal: MEAL_IDS.includes(x.meal as Meal) ? (x.meal as Meal) : 'snacks',
    foodId: strOrNull(x.foodId),
    name: str(x.name),
    grams: numOrNull(x.grams),
    servings: numOrNull(x.servings),
    servingName: strOrNull(x.servingName),
    kcal: num(x.kcal),
    protein: num(x.protein),
    carbs: num(x.carbs),
    fat: num(x.fat),
    updatedAt: num(x.updatedAt),
  }),
  water: (x): Water => ({ id: str(x.id), day: str(x.day), ml: num(x.ml), updatedAt: num(x.updatedAt) }),
  exercise: (x): Exercise => ({ id: str(x.id), day: str(x.day), name: str(x.name), kcal: num(x.kcal), updatedAt: num(x.updatedAt) }),
  weights: (x): Weight => ({ id: str(x.id), day: str(x.day), kg: num(x.kg), updatedAt: num(x.updatedAt) }),
}

export function normSettings(x: Partial<Settings>, fallback: Settings): Settings {
  return {
    kcal: num(x.kcal, fallback.kcal),
    protein: num(x.protein, fallback.protein),
    carbs: num(x.carbs, fallback.carbs),
    fat: num(x.fat, fallback.fat),
    waterMl: num(x.waterMl, fallback.waterMl),
    waterStepMl: num(x.waterStepMl, fallback.waterStepMl),
    updatedAt: num(x.updatedAt, 0),
  }
}

/** Keeps only well-formed records: an id, and a valid day where the kind has one. */
export function cleanList<K extends Kind>(kind: K, list: unknown): StoreData[K] {
  if (!Array.isArray(list)) return []
  return list
    .filter((x): x is Loose => !!x && typeof x === 'object' && typeof (x as Loose).id === 'string' && (x as Loose).id !== '')
    .map((x) => NORM[kind](x))
    .filter((r) => !('day' in r) || isDay(r.day)) as StoreData[K]
}
