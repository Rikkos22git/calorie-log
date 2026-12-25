/** Pure nutrition math. Everything is computed from the stored records; nothing here is saved. */
import { addDays, weekStart } from './dates'
import type { Day, Entry, Meal, Nutrients, StoreData } from './types'

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

const scale = (n: Nutrients, f: number): Nutrients => ({ kcal: n.kcal * f, protein: n.protein * f, carbs: n.carbs * f, fat: n.fat * f })
export const add = (a: Nutrients, b: Nutrients): Nutrients => ({
  kcal: a.kcal + b.kcal,
  protein: a.protein + b.protein,
  carbs: a.carbs + b.carbs,
  fat: a.fat + b.fat,
})

/** What one entry adds: per-100 g numbers × grams / 100, or a quick-add's own numbers. */
export function entryNutrients(e: Entry): Nutrients {
  return e.grams == null ? { kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat } : scale(e, e.grams / 100)
}

export const sumEntries = (entries: Entry[]): Nutrients => entries.reduce((t, e) => add(t, entryNutrients(e)), ZERO)

export interface DaySummary {
  eaten: Nutrients
  byMeal: Record<Meal, Nutrients>
  exerciseKcal: number
  /** Target + exercise. */
  budget: number
  /** Budget − eaten; negative when over. */
  remaining: number
  waterMl: number
  weightKg: number | null
}

export function daySummary(data: StoreData, day: Day): DaySummary {
  const entries = data.entries.filter((e) => e.day === day)
  const byMeal = { breakfast: ZERO, lunch: ZERO, dinner: ZERO, snacks: ZERO }
  for (const e of entries) byMeal[e.meal] = add(byMeal[e.meal], entryNutrients(e))
  const eaten = sumEntries(entries)
  const exerciseKcal = data.exercise.filter((x) => x.day === day).reduce((t, x) => t + x.kcal, 0)
  const budget = data.settings.kcal + exerciseKcal
  return {
    eaten,
    byMeal,
    exerciseKcal,
    budget,
    remaining: budget - eaten.kcal,
    waterMl: data.water.filter((w) => w.day === day).reduce((t, w) => t + w.ml, 0),
    weightKg: data.weights.find((w) => w.day === day)?.kg ?? null,
  }
}

export interface WeightPoint {
  day: Day
  kg: number
  /** Average of the weigh-ins in the 7 days ending on this day. */
  avgKg: number
}

/** Weigh-ins oldest first, each with its trailing 7-day average (only days that have a weigh-in count). */
export function weightTrend(data: StoreData, from?: Day): WeightPoint[] {
  const sorted = [...data.weights].sort((a, b) => a.day.localeCompare(b.day))
  return sorted
    .map((w) => {
      const start = addDays(w.day, -6)
      const window = sorted.filter((x) => x.day >= start && x.day <= w.day)
      return { day: w.day, kg: w.kg, avgKg: window.reduce((t, x) => t + x.kg, 0) / window.length }
    })
    .filter((p) => !from || p.day >= from)
}

export interface CaloriePoint {
  day: Day
  kcal: number
  budget: number
  logged: boolean
}

/** One point per day from `from` to `to` inclusive. Days with no entries have `logged: false`. */
export function calorieSeries(data: StoreData, from: Day, to: Day): CaloriePoint[] {
  const out: CaloriePoint[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const entries = data.entries.filter((e) => e.day === d)
    const exercise = data.exercise.filter((x) => x.day === d).reduce((t, x) => t + x.kcal, 0)
    out.push({ day: d, kcal: sumEntries(entries).kcal, budget: data.settings.kcal + exercise, logged: entries.length > 0 })
  }
  return out
}

export interface WeekAverage extends Nutrients {
  week: Day
  /** Days in that week with at least one entry; the averages are over these days only. */
  days: number
}

/** Average daily kcal and macros per Monday–Sunday week, counting only days that have entries. */
export function weeklyAverages(data: StoreData, from: Day, to: Day): WeekAverage[] {
  const days = new Map<Day, Entry[]>()
  for (const e of data.entries) if (e.day >= from && e.day <= to) days.set(e.day, [...(days.get(e.day) ?? []), e])
  const weeks = new Map<Day, { total: Nutrients; days: number }>()
  for (const [day, entries] of days) {
    const w = weekStart(day)
    const acc = weeks.get(w) ?? { total: ZERO, days: 0 }
    weeks.set(w, { total: add(acc.total, sumEntries(entries)), days: acc.days + 1 })
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, { total, days }]) => ({ week, days, ...scale(total, 1 / days) }))
}

/** Rounds for display: kcal to whole numbers, grams to one decimal under 10 g. */
export const fmtKcal = (n: number) => String(Math.round(n))
export const fmtGrams = (n: number) => (Math.abs(n) < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)))
