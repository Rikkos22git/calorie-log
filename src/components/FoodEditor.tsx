import { useState } from 'react'
import type { Food } from '../lib/types'
import { newId } from '../lib/actions'
import { NumberField, Sheet, TextField, numText, parseNum } from './ui'

/** Create or edit a saved food: nutrition per 100 g, plus an optional named serving. */
export function FoodEditor({ food, initialName = '', onSave, onClose, onDelete }: { food?: Food; initialName?: string; onSave: (f: Food) => void; onClose: () => void; onDelete?: () => void }) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [kcal, setKcal] = useState(numText(food?.kcal))
  const [protein, setProtein] = useState(numText(food?.protein))
  const [carbs, setCarbs] = useState(numText(food?.carbs))
  const [fat, setFat] = useState(numText(food?.fat))
  const [servingName, setServingName] = useState(food?.servingName ?? '')
  const [servingGrams, setServingGrams] = useState(numText(food?.servingGrams))
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const k = parseNum(kcal)
    const nums = [protein, carbs, fat].map((x) => (x.trim() === '' ? 0 : parseNum(x)))
    const sg = parseNum(servingGrams)
    const sn = servingName.trim()
    if (!name.trim()) return setError('Give the food a name.')
    if (k == null || k < 0) return setError('Enter the kcal per 100 g.')
    if (nums.some((n) => n == null || n < 0)) return setError('Protein, carbs and fat must be numbers (or blank for 0).')
    if ((sn && (sg == null || sg <= 0)) || (!sn && servingGrams.trim())) return setError('A serving needs both a name and its weight in grams, or neither.')
    const [p, c, f] = nums as number[]
    onSave({
      id: food?.id ?? newId(),
      name: name.trim(),
      kcal: k,
      protein: p,
      carbs: c,
      fat: f,
      servingName: sn || null,
      servingGrams: sn ? sg : null,
      ...(food?.updatedAt ? { updatedAt: food.updatedAt } : {}),
    })
  }

  return (
    <Sheet
      title={food ? 'Edit food' : 'New food'}
      onClose={onClose}
      footer={
        <>
          {onDelete && (
            <button type="button" className="btn btn-danger-text" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={save}>
            Save food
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
        <TextField label="Name" value={name} onChange={setName} autoFocus={!food && !initialName} placeholder="e.g. Greek yoghurt" />
        <p className="form-section">Per 100 g, as on the label</p>
        <div className="grid-2">
          <NumberField label="Energy" unit="kcal" value={kcal} onChange={setKcal} autoFocus={!food && !!initialName} />
          <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} />
          <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
          <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
        </div>
        <p className="form-section">Serving (optional)</p>
        <div className="grid-2">
          <TextField label="Name" value={servingName} onChange={setServingName} placeholder="e.g. slice" />
          <NumberField label="Weight" unit="g" value={servingGrams} onChange={setServingGrams} />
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
