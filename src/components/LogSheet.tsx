import { useMemo, useState } from 'react'
import { MEALS, type Day, type Entry, type Food, type Meal } from '../lib/types'
import { entryFromFood, newId, saveEntry, saveFood } from '../lib/actions'
import { entryNutrients, fmtGrams, fmtKcal } from '../lib/nutrition'
import { useStore } from '../lib/store'
import { FoodEditor } from './FoodEditor'
import { Icon, NumberField, Sheet, TextField, numText, parseNum } from './ui'

type Step = { kind: 'pick' } | { kind: 'amount'; food: Food } | { kind: 'quick' } | { kind: 'new-food'; name: string; scan?: boolean }

/** Add to a meal: pick a saved food (recent first) and an amount, or quick-add plain numbers. */
export function LogSheet({ day, meal: initialMeal, onClose }: { day: Day; meal: Meal; onClose: () => void }) {
  const { data, update } = useStore()
  const [step, setStep] = useState<Step>({ kind: 'pick' })
  const [meal, setMeal] = useState<Meal>(initialMeal)
  const [query, setQuery] = useState('')

  // Recently logged foods first, then the rest by name.
  const foods = useMemo(() => {
    const lastUsed = new Map<string, string>()
    for (const e of data.entries) if (e.foodId && (lastUsed.get(e.foodId) ?? '') < e.day) lastUsed.set(e.foodId, e.day)
    const q = query.trim().toLowerCase()
    return data.foods
      .filter((f) => !q || f.name.toLowerCase().includes(q))
      .sort((a, b) => (lastUsed.get(b.id) ?? '').localeCompare(lastUsed.get(a.id) ?? '') || a.name.localeCompare(b.name))
  }, [data.foods, data.entries, query])

  const add = (e: Entry) => {
    update((d) => saveEntry(d, e))
    onClose()
  }

  if (step.kind === 'new-food')
    return (
      <FoodEditor
        initialName={step.name}
        startScanning={step.scan}
        onClose={() => setStep({ kind: 'pick' })}
        onSave={(f) => {
          update((d) => saveFood(d, f))
          setStep({ kind: 'amount', food: f })
        }}
      />
    )
  if (step.kind === 'amount') return <AmountSheet food={step.food} day={day} meal={meal} setMeal={setMeal} onBack={() => setStep({ kind: 'pick' })} onAdd={add} onClose={onClose} />
  if (step.kind === 'quick') return <QuickAddSheet day={day} meal={meal} setMeal={setMeal} onAdd={add} onClose={onClose} />

  return (
    <Sheet title={`Add to ${MEALS.find((m) => m.id === meal)!.label.toLowerCase()}`} onClose={onClose}>
      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Search your foods" aria-label="Search your foods" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus={data.foods.length > 0} />
      </label>
      <div className="row-actions">
        <button type="button" className="btn" onClick={() => setStep({ kind: 'new-food', name: query.trim() })}>
          <Icon name="plus" size={18} /> New food{query.trim() ? ` “${query.trim()}”` : ''}
        </button>
        <button type="button" className="btn" onClick={() => setStep({ kind: 'quick' })}>
          Quick add
        </button>
        <button type="button" className="btn" onClick={() => setStep({ kind: 'new-food', name: query.trim(), scan: true })}>
          Scan label
        </button>
      </div>
      {foods.length > 0 ? (
        <ul className="list">
          {foods.map((f) => (
            <li key={f.id}>
              <button type="button" className="list-row" onClick={() => setStep({ kind: 'amount', food: f })}>
                <span className="list-main">
                  <span className="list-title">{f.name}</span>
                  <span className="list-sub">
                    {fmtKcal(f.kcal)} kcal per 100 g{f.servingName ? ` · ${f.servingName} ${fmtGrams(f.servingGrams!)} g` : ''}
                  </span>
                </span>
                <Icon name="right" size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{data.foods.length ? 'No food matches that search.' : 'No saved foods yet. Add one from its label, and next time it’s one tap.'}</p>
      )}
    </Sheet>
  )
}

function MealPicker({ meal, setMeal }: { meal: Meal; setMeal: (m: Meal) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Meal">
      {MEALS.map((m) => (
        <button key={m.id} type="button" role="radio" aria-checked={m.id === meal} onClick={() => setMeal(m.id)}>
          {m.label}
        </button>
      ))}
    </div>
  )
}

function Preview({ entry }: { entry: Entry }) {
  const n = entryNutrients(entry)
  return (
    <p className="preview" aria-live="polite">
      <strong>{fmtKcal(n.kcal)} kcal</strong>
      <span>P {fmtGrams(n.protein)} g</span>
      <span>C {fmtGrams(n.carbs)} g</span>
      <span>F {fmtGrams(n.fat)} g</span>
    </p>
  )
}

/** Amount for a food entry, by grams or servings. Also used to edit an existing entry. */
export function AmountSheet({
  food,
  entry,
  day,
  meal,
  setMeal,
  onAdd,
  onBack,
  onClose,
  onDelete,
}: {
  /** The food's numbers (a saved food, or an existing entry's own copy). */
  food: Food
  entry?: Entry
  day: Day
  meal: Meal
  setMeal: (m: Meal) => void
  onAdd: (e: Entry) => void
  onBack?: () => void
  onClose: () => void
  onDelete?: () => void
}) {
  const hasServing = food.servingName != null && food.servingGrams != null
  const [byServing, setByServing] = useState(entry ? entry.servings != null && hasServing : hasServing)
  const [amount, setAmount] = useState(
    entry ? numText(entry.servings != null && hasServing ? entry.servings : entry.grams) : hasServing ? '1' : '100',
  )
  const n = parseNum(amount)
  const valid = n != null && n > 0
  const grams = valid ? (byServing ? n * food.servingGrams! : n) : 0
  const draft: Entry = { ...entryFromFood(food, day, meal, grams, byServing && valid ? n : null, entry?.id ?? newId()), ...(entry?.updatedAt ? { updatedAt: entry.updatedAt } : {}) }
  if (entry) {
    // Editing keeps the entry's own copy of the food (its name and numbers at the time).
    Object.assign(draft, { foodId: entry.foodId, name: entry.name })
  }

  return (
    <Sheet
      title={food.name}
      onClose={onClose}
      footer={
        <>
          {onBack && (
            <button type="button" className="btn" onClick={onBack}>
              Back
            </button>
          )}
          {onDelete && (
            <button type="button" className="btn btn-danger-text" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={!valid} onClick={() => onAdd(draft)}>
            {entry ? 'Save' : 'Add'}
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onAdd(draft)
        }}
      >
        <MealPicker meal={meal} setMeal={setMeal} />
        {hasServing && (
          <div className="segmented" role="radiogroup" aria-label="Amount in">
            <button
              type="button"
              role="radio"
              aria-checked={byServing}
              onClick={() => {
                if (!byServing && valid) setAmount(numText(n / food.servingGrams!))
                setByServing(true)
              }}
            >
              {food.servingName} ({fmtGrams(food.servingGrams!)} g)
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!byServing}
              onClick={() => {
                if (byServing && valid) setAmount(numText(n * food.servingGrams!))
                setByServing(false)
              }}
            >
              Grams
            </button>
          </div>
        )}
        <NumberField label={byServing ? `How many (${food.servingName})` : 'Amount'} unit={byServing ? '×' : 'g'} value={amount} onChange={setAmount} autoFocus />
        {valid ? <Preview entry={draft} /> : <p className="preview">Enter an amount above zero.</p>}
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}

/** A plain entry without a saved food: a name and absolute numbers. Also edits one. */
export function QuickAddSheet({
  entry,
  day,
  meal,
  setMeal,
  onAdd,
  onClose,
  onDelete,
}: {
  entry?: Entry
  day: Day
  meal: Meal
  setMeal: (m: Meal) => void
  onAdd: (e: Entry) => void
  onClose: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(entry?.name ?? '')
  const [kcal, setKcal] = useState(numText(entry?.kcal))
  const [protein, setProtein] = useState(entry ? numText(entry.protein) : '')
  const [carbs, setCarbs] = useState(entry ? numText(entry.carbs) : '')
  const [fat, setFat] = useState(entry ? numText(entry.fat) : '')
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const k = parseNum(kcal)
    const nums = [protein, carbs, fat].map((x) => (x.trim() === '' ? 0 : parseNum(x)))
    if (k == null || k < 0) return setError('Enter the kcal.')
    if (nums.some((x) => x == null || x < 0)) return setError('Protein, carbs and fat must be numbers (or blank for 0).')
    const [p, c, f] = nums as number[]
    onAdd({
      id: entry?.id ?? newId(),
      day,
      meal,
      foodId: null,
      name: name.trim() || 'Quick add',
      grams: null,
      servings: null,
      servingName: null,
      kcal: k,
      protein: p,
      carbs: c,
      fat: f,
      ...(entry?.updatedAt ? { updatedAt: entry.updatedAt } : {}),
    })
  }

  return (
    <Sheet
      title={entry ? 'Edit quick add' : 'Quick add'}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button type="button" className="btn btn-danger-text" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={save}>
            {entry ? 'Save' : 'Add'}
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <MealPicker meal={meal} setMeal={setMeal} />
        <TextField label="Name (optional)" value={name} onChange={setName} placeholder="e.g. Office cake" />
        <div className="grid-2">
          <NumberField label="Energy" unit="kcal" value={kcal} onChange={setKcal} autoFocus={!entry} />
          <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} />
          <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
          <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
