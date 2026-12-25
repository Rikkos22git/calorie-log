/** Pure transitions on the working copy. Screens call them through `store.update`, which stamps `updatedAt`. */
import type { Day, Entry, Exercise, Food, Meal, Settings, StoreData, Water } from './types'
import { KINDS } from './types'
import type { Rec } from './records'

/** UUID v4. `crypto.randomUUID` is missing outside secure contexts (e.g. testing over http on the LAN). */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function upsert<T extends Rec>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id)
  if (i < 0) return [...list, item]
  const next = [...list]
  next[i] = item
  return next
}
const without = <T extends Rec>(list: T[], id: string) => list.filter((x) => x.id !== id)

export const saveFood = (d: StoreData, f: Food): StoreData => ({ ...d, foods: upsert(d.foods, f) })
/** Past entries keep their own copy of the food, so deleting it changes no history. */
export const deleteFood = (d: StoreData, id: string): StoreData => ({ ...d, foods: without(d.foods, id) })

/** An entry from a saved food, by grams. `servings` only records how it was entered. */
export function entryFromFood(food: Food, day: Day, meal: Meal, grams: number, servings: number | null = null, id = newId()): Entry {
  return {
    id,
    day,
    meal,
    foodId: food.id,
    name: food.name,
    grams,
    servings,
    servingName: servings != null ? food.servingName : null,
    kcal: food.kcal,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
  }
}

export const saveEntry = (d: StoreData, e: Entry): StoreData => ({ ...d, entries: upsert(d.entries, e) })
export const deleteEntry = (d: StoreData, id: string): StoreData => ({ ...d, entries: without(d.entries, id) })

/** Copies a meal's entries from one day into another day's meal, as new entries. */
export function copyMeal(d: StoreData, fromDay: Day, fromMeal: Meal, toDay: Day, toMeal: Meal, makeId = newId): StoreData {
  const copies = d.entries
    .filter((e) => e.day === fromDay && e.meal === fromMeal)
    .map(({ updatedAt: _, ...e }) => ({ ...e, id: makeId(), day: toDay, meal: toMeal }))
  return copies.length ? { ...d, entries: [...d.entries, ...copies] } : d
}

export const addWater = (d: StoreData, day: Day, ml: number, id = newId()): StoreData => ({ ...d, water: [...d.water, { id, day, ml } as Water] })
export const deleteWater = (d: StoreData, id: string): StoreData => ({ ...d, water: without(d.water, id) })

export const saveExercise = (d: StoreData, x: Exercise): StoreData => ({ ...d, exercise: upsert(d.exercise, x) })
export const deleteExercise = (d: StoreData, id: string): StoreData => ({ ...d, exercise: without(d.exercise, id) })

/** One weigh-in per day: its id is the day. */
export function setWeight(d: StoreData, day: Day, kg: number): StoreData {
  const old = d.weights.find((w) => w.id === day)
  return { ...d, weights: upsert(d.weights, old ? { ...old, kg } : { id: day, day, kg }) }
}
export const deleteWeight = (d: StoreData, day: Day): StoreData => ({ ...d, weights: without(d.weights, day) })

export const saveSettings = (d: StoreData, s: Settings): StoreData => ({ ...d, settings: s })

/**
 * Merges a backup into the working copy. Never deletes: records missing here are added, and a
 * record on both sides keeps whichever edit is newer. Ids are kept, so importing twice adds nothing.
 */
export function mergeImport(d: StoreData, incoming: StoreData): { data: StoreData; added: number; updated: number } {
  let added = 0
  let updated = 0
  const out: StoreData = { ...d }
  for (const kind of KINDS) {
    let list = d[kind] as Rec[]
    for (const r of incoming[kind] as Rec[]) {
      const mine = list.find((x) => x.id === r.id)
      if (!mine) {
        list = [...list, r]
        added++
      } else if ((r.updatedAt ?? 0) > (mine.updatedAt ?? 0) && JSON.stringify(r) !== JSON.stringify(mine)) {
        list = upsert(list, r)
        updated++
      }
    }
    ;(out[kind] as Rec[]) = list
  }
  if ((incoming.settings.updatedAt ?? 0) > (d.settings.updatedAt ?? 0)) out.settings = incoming.settings
  return { data: out, added, updated }
}
