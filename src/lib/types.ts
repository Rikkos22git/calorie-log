/** Calendar day in local time, `YYYY-MM-DD`. */
export type Day = string

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks'
export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
]

export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** A saved food. Nutrients are per 100 g. */
export interface Food extends Nutrients {
  id: string
  name: string
  /** Optional named serving, e.g. "slice" = 30 g. Both set or both null. */
  servingName: string | null
  servingGrams: number | null
  updatedAt?: number
}

/**
 * One logged item. Keeps its own copy of the food's name and numbers, so editing or
 * deleting the food later never changes history.
 * - From a food: `grams` is set and the nutrients are **per 100 g**.
 * - Quick-add: `grams` is null and the nutrients are the **absolute** amounts.
 */
export interface Entry extends Nutrients {
  id: string
  day: Day
  meal: Meal
  foodId: string | null
  name: string
  grams: number | null
  /** How it was entered, for display: 2 × "slice". `grams` is always the truth. */
  servings: number | null
  servingName: string | null
  updatedAt?: number
}

export interface Water {
  id: string
  day: Day
  ml: number
  updatedAt?: number
}

export interface Exercise {
  id: string
  day: Day
  name: string
  kcal: number
  updatedAt?: number
}

/** One weigh-in per day: the id is the day, so two devices converge on one record. */
export interface Weight {
  id: Day
  day: Day
  kg: number
  updatedAt?: number
}

export interface Settings {
  kcal: number
  protein: number
  carbs: number
  fat: number
  waterMl: number
  /** Amount one tap on "+ water" adds. */
  waterStepMl: number
  updatedAt?: number
}

export interface StoreData {
  version: 1
  settings: Settings
  foods: Food[]
  entries: Entry[]
  water: Water[]
  exercise: Exercise[]
  weights: Weight[]
}

/** The record lists that sync, in a fixed order. */
export const KINDS = ['foods', 'entries', 'water', 'exercise', 'weights'] as const
export type Kind = (typeof KINDS)[number]
