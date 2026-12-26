import { useState, type ReactNode } from 'react'
import { MEALS, type Day, type Entry, type Exercise, type Food, type Meal } from '../lib/types'
import { addWater, copyMeal, deleteEntry, deleteExercise, deleteWater, deleteWeight, newId, saveEntry, saveExercise, setWeight } from '../lib/actions'
import { addDays, formatLong, formatShort, todayISO } from '../lib/dates'
import { daySummary, entryNutrients, fmtGrams, fmtKcal } from '../lib/nutrition'
import { useStore } from '../lib/store'
import { navigate } from '../lib/nav'
import { isDay } from '../lib/records'
import { AmountSheet, LogSheet, QuickAddSheet } from '../components/LogSheet'
import { Confirm, Icon, Meter, NumberField, Sheet, TextField, numText, parseNum } from '../components/ui'

type Open =
  | { kind: 'log'; meal: Meal }
  | { kind: 'entry'; entry: Entry }
  | { kind: 'copy'; meal: Meal }
  | { kind: 'water' }
  | { kind: 'exercise'; item?: Exercise }
  | { kind: 'weight' }
  | null

const dayLabel = (day: Day, today: Day) =>
  day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : day === addDays(today, 1) ? 'Tomorrow' : formatLong(day)

export function TodayScreen({ day: routeDay }: { day?: string }) {
  const { data, update } = useStore()
  const today = todayISO()
  const day = isDay(routeDay) ? routeDay : today
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)
  const s = daySummary(data, day)
  const t = data.settings
  const go = (d: Day) => navigate(d === today ? 'today' : `today/${d}`)
  const over = s.remaining < 0

  return (
    <div className="screen">
      <header className="day-nav">
        <button type="button" className="icon-btn" onClick={() => go(addDays(day, -1))} aria-label="Previous day">
          <Icon name="left" />
        </button>
        <div className="day-nav-title">
          <h1>{dayLabel(day, today)}</h1>
          {day !== today && (
            <button type="button" className="btn-text" onClick={() => go(today)}>
              Back to today
            </button>
          )}
        </div>
        <button type="button" className="icon-btn" onClick={() => go(addDays(day, 1))} aria-label="Next day">
          <Icon name="right" />
        </button>
      </header>

      <section className="card budget" aria-label="Calories">
        <div className="budget-top">
          <Ring value={s.eaten.kcal} max={s.budget} over={over}>
            <span className={`numeral-xl${over ? ' is-over' : ''}`}>{fmtKcal(Math.abs(s.remaining))}</span>
            <span className="budget-label">{over ? 'kcal over' : 'kcal left'}</span>
          </Ring>
          <dl className="budget-facts">
            <div>
              <dt>Eaten</dt>
              <dd>{fmtKcal(s.eaten.kcal)} kcal</dd>
            </div>
            <div>
              <dt>Budget</dt>
              <dd>{fmtKcal(s.budget)} kcal</dd>
              {s.exerciseKcal > 0 && <p className="budget-sub">{fmtKcal(t.kcal)} + {fmtKcal(s.exerciseKcal)} exercise</p>}
            </div>
          </dl>
        </div>
        <dl className="macros">
          {(
            [
              ['protein', 'Protein', s.eaten.protein, t.protein],
              ['carbs', 'Carbs', s.eaten.carbs, t.carbs],
              ['fat', 'Fat', s.eaten.fat, t.fat],
            ] as const
          ).map(([tone, label, eaten, goal]) => (
            <div key={tone} className="macro">
              <dt>{label}</dt>
              <dd>
                <span className="macro-num">{fmtGrams(eaten)}</span>
                <span className="macro-goal"> / {fmtGrams(goal)} g</span>
              </dd>
              <Meter value={eaten} max={goal} tone={tone} />
            </div>
          ))}
        </dl>
      </section>

      {MEALS.map((m) => {
        const entries = data.entries.filter((e) => e.day === day && e.meal === m.id)
        return (
          <section key={m.id} className="card meal" aria-labelledby={`meal-${m.id}`}>
            <header className="card-head">
              <h2 id={`meal-${m.id}`}>{m.label}</h2>
              <span className="card-total">{entries.length ? `${fmtKcal(s.byMeal[m.id].kcal)} kcal` : ''}</span>
              <button type="button" className="icon-btn" aria-label={`Copy ${m.label.toLowerCase()} from another day`} onClick={() => setOpen({ kind: 'copy', meal: m.id })}>
                <Icon name="more" />
              </button>
            </header>
            {entries.length > 0 && (
              <ul className="list">
                {entries.map((e) => {
                  const n = entryNutrients(e)
                  return (
                    <li key={e.id}>
                      <button type="button" className="list-row" onClick={() => setOpen({ kind: 'entry', entry: e })}>
                        <span className="list-main">
                          <span className="list-title">{e.name}</span>
                          <span className="list-sub">{amountText(e)}</span>
                        </span>
                        <span className="list-value">{fmtKcal(n.kcal)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <button type="button" className="add-row" onClick={() => setOpen({ kind: 'log', meal: m.id })}>
              <Icon name="plus" size={18} /> Add food
            </button>
          </section>
        )
      })}

      <div className="tiles">
        <button type="button" className="card tile" onClick={() => setOpen({ kind: 'water' })}>
          <span className="tile-label">Water</span>
          <span className="tile-value">
            {fmtKcal(s.waterMl)}
            <small> / {fmtKcal(t.waterMl)} ml</small>
          </span>
          <Meter value={s.waterMl} max={t.waterMl} tone="water" />
        </button>
        <button type="button" className="card tile" onClick={() => setOpen({ kind: 'weight' })}>
          <span className="tile-label">Weight</span>
          <span className="tile-value">{s.weightKg != null ? <>{numText(s.weightKg)}<small> kg</small></> : <small>Add weigh-in</small>}</span>
        </button>
      </div>
      <button
        type="button"
        className="btn btn-block water-quick"
        onClick={() => update((d) => addWater(d, day, t.waterStepMl))}
      >
        <Icon name="plus" size={18} /> {fmtKcal(t.waterStepMl)} ml water
      </button>

      <section className="card" aria-labelledby="exercise-h">
        <header className="card-head">
          <h2 id="exercise-h">Exercise</h2>
          <span className="card-total">{s.exerciseKcal > 0 ? `+${fmtKcal(s.exerciseKcal)} kcal` : ''}</span>
        </header>
        {data.exercise.some((x) => x.day === day) && (
          <ul className="list">
            {data.exercise
              .filter((x) => x.day === day)
              .map((x) => (
                <li key={x.id}>
                  <button type="button" className="list-row" onClick={() => setOpen({ kind: 'exercise', item: x })}>
                    <span className="list-main">
                      <span className="list-title">{x.name || 'Exercise'}</span>
                    </span>
                    <span className="list-value">+{fmtKcal(x.kcal)}</span>
                  </button>
                </li>
              ))}
          </ul>
        )}
        <button type="button" className="add-row" onClick={() => setOpen({ kind: 'exercise' })}>
          <Icon name="plus" size={18} /> Add exercise
        </button>
      </section>

      {open?.kind === 'log' && <LogSheet day={day} meal={open.meal} onClose={close} />}
      {open?.kind === 'entry' && <EntryEditor entry={open.entry} onClose={close} />}
      {open?.kind === 'copy' && <CopyMealSheet day={day} meal={open.meal} onClose={close} />}
      {open?.kind === 'water' && <WaterSheet day={day} onClose={close} />}
      {open?.kind === 'exercise' && <ExerciseSheet day={day} item={open.item} onClose={close} />}
      {open?.kind === 'weight' && <WeightSheet day={day} onClose={close} />}
    </div>
  )
}

/** The day's kcal against its budget, as a ring: blue to violet, red once over. */
function Ring({ value, max, over, children }: { value: number; max: number; over: boolean; children: ReactNode }) {
  const r = 56
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="ring">
      <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--accent)" />
            <stop offset="1" stopColor="var(--violet)" />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx="66" cy="66" r={r} fill="none" strokeWidth="12" />
        {pct > 0 && (
          <circle cx="66" cy="66" r={r} fill="none" strokeWidth="12" strokeLinecap="round" stroke={over ? 'var(--over)' : 'url(#ring-grad)'} strokeDasharray={`${pct * c} ${c}`} />
        )}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}

function amountText(e: Entry): string {
  if (e.grams == null) return [e.protein, e.carbs, e.fat].some((x) => x > 0) ? `P ${fmtGrams(e.protein)} · C ${fmtGrams(e.carbs)} · F ${fmtGrams(e.fat)} g` : 'Quick add'
  if (e.servings != null && e.servingName) return `${numText(e.servings)} × ${e.servingName} · ${fmtGrams(e.grams)} g`
  return `${fmtGrams(e.grams)} g`
}

function EntryEditor({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { update } = useStore()
  const [meal, setMeal] = useState<Meal>(entry.meal)
  const [confirming, setConfirming] = useState(false)
  const save = (e: Entry) => {
    update((d) => saveEntry(d, { ...e, meal }))
    onClose()
  }
  if (confirming)
    return (
      <Confirm
        title="Delete entry?"
        message={`Remove ${entry.name} from this day?`}
        action="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          update((d) => deleteEntry(d, entry.id))
          onClose()
        }}
      />
    )
  if (entry.grams == null)
    return <QuickAddSheet entry={entry} day={entry.day} meal={meal} setMeal={setMeal} onAdd={save} onClose={onClose} onDelete={() => setConfirming(true)} />
  // The entry's own copy of the food, so editing the amount uses the numbers it was logged with.
  const food: Food = {
    id: entry.foodId ?? entry.id,
    name: entry.name,
    kcal: entry.kcal,
    protein: entry.protein,
    carbs: entry.carbs,
    fat: entry.fat,
    servingName: entry.servings != null && entry.servingName ? entry.servingName : null,
    servingGrams: entry.servings != null && entry.servingName && entry.servings > 0 ? entry.grams / entry.servings : null,
  }
  return <AmountSheet food={food} entry={entry} day={entry.day} meal={meal} setMeal={setMeal} onAdd={save} onClose={onClose} onDelete={() => setConfirming(true)} />
}

function CopyMealSheet({ day, meal, onClose }: { day: Day; meal: Meal; onClose: () => void }) {
  const { data, update } = useStore()
  const label = MEALS.find((m) => m.id === meal)!.label
  // The most recent earlier days that have this meal logged.
  const days = [...new Set(data.entries.filter((e) => e.meal === meal && e.day !== day).map((e) => e.day))]
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 7)
  return (
    <Sheet title={`Copy ${label.toLowerCase()} from…`} onClose={onClose}>
      {days.length ? (
        <ul className="list">
          {days.map((d) => {
            const entries = data.entries.filter((e) => e.day === d && e.meal === meal)
            const kcal = entries.reduce((t, e) => t + entryNutrients(e).kcal, 0)
            return (
              <li key={d}>
                <button
                  type="button"
                  className="list-row"
                  onClick={() => {
                    update((x) => copyMeal(x, d, meal, day, meal))
                    onClose()
                  }}
                >
                  <span className="list-main">
                    <span className="list-title">{d === addDays(todayISO(), -1) ? 'Yesterday' : formatShort(d)}</span>
                    <span className="list-sub">{entries.map((e) => e.name).join(', ')}</span>
                  </span>
                  <span className="list-value">{fmtKcal(kcal)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="empty">No other day has {label.toLowerCase()} logged yet.</p>
      )}
    </Sheet>
  )
}

function WaterSheet({ day, onClose }: { day: Day; onClose: () => void }) {
  const { data, update } = useStore()
  const [ml, setMl] = useState('')
  const items = data.water.filter((w) => w.day === day)
  const n = parseNum(ml)
  return (
    <Sheet title="Water" onClose={onClose}>
      <form
        className="form inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (n != null && n > 0) {
            update((d) => addWater(d, day, n))
            setMl('')
          }
        }}
      >
        <NumberField label="Add an amount" unit="ml" value={ml} onChange={setMl} autoFocus />
        <button type="submit" className="btn btn-primary" disabled={n == null || n <= 0}>
          Add
        </button>
      </form>
      {items.length ? (
        <ul className="list">
          {items.map((w) => (
            <li key={w.id} className="list-row static">
              <span className="list-main">
                <span className="list-title">{fmtKcal(w.ml)} ml</span>
              </span>
              <button type="button" className="btn-text" onClick={() => update((d) => deleteWater(d, w.id))} aria-label={`Remove ${fmtKcal(w.ml)} ml`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No water logged on this day.</p>
      )}
    </Sheet>
  )
}

function ExerciseSheet({ day, item, onClose }: { day: Day; item?: Exercise; onClose: () => void }) {
  const { update } = useStore()
  const [name, setName] = useState(item?.name ?? '')
  const [kcal, setKcal] = useState(numText(item?.kcal))
  const [confirming, setConfirming] = useState(false)
  const k = parseNum(kcal)
  const valid = k != null && k > 0
  const save = () => {
    if (!valid) return
    update((d) => saveExercise(d, { id: item?.id ?? newId(), day, name: name.trim(), kcal: k, ...(item?.updatedAt ? { updatedAt: item.updatedAt } : {}) }))
    onClose()
  }
  if (confirming && item)
    return (
      <Confirm
        title="Delete exercise?"
        message={`Remove ${item.name || 'this exercise'} (+${fmtKcal(item.kcal)} kcal)?`}
        action="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          update((d) => deleteExercise(d, item.id))
          onClose()
        }}
      />
    )
  return (
    <Sheet
      title={item ? 'Edit exercise' : 'Add exercise'}
      onClose={onClose}
      footer={
        <>
          {item && (
            <button type="button" className="btn btn-danger-text" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={!valid} onClick={save}>
            {item ? 'Save' : 'Add'}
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
        <NumberField label="Calories burned" unit="kcal" value={kcal} onChange={setKcal} autoFocus />
        <TextField label="Name (optional)" value={name} onChange={setName} placeholder="e.g. Run" />
        <p className="hint">Burned calories raise this day’s budget.</p>
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}

function WeightSheet({ day, onClose }: { day: Day; onClose: () => void }) {
  const { data, update } = useStore()
  const current = data.weights.find((w) => w.day === day)
  const [kg, setKg] = useState(numText(current?.kg))
  const [confirming, setConfirming] = useState(false)
  const n = parseNum(kg)
  const valid = n != null && n > 0 && n < 700
  const save = () => {
    if (!valid) return
    update((d) => setWeight(d, day, n))
    onClose()
  }
  if (confirming && current)
    return (
      <Confirm
        title="Delete weigh-in?"
        message={`Remove ${numText(current.kg)} kg from ${formatShort(day)}?`}
        action="Delete"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          update((d) => deleteWeight(d, day))
          onClose()
        }}
      />
    )
  return (
    <Sheet
      title="Weigh-in"
      onClose={onClose}
      footer={
        <>
          {current && (
            <button type="button" className="btn btn-danger-text" onClick={() => setConfirming(true)}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={!valid} onClick={save}>
            Save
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
        <NumberField label={`Weight on ${formatShort(day)}`} unit="kg" value={kg} onChange={setKg} autoFocus />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}
